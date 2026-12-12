"""Serve the approved 0.24 questionnaire with the single reader's PostgreSQL profile."""
import base64
import json
import re
from functools import lru_cache
from hashlib import sha256
from pathlib import Path

from fastapi import APIRouter
from fastapi.responses import HTMLResponse, Response
from pydantic import BaseModel, Field

from . import db

router = APIRouter()
release = Path(__file__).resolve().parents[2] / "releases/0.24/Echoes-Web-0.24.html"


class Profile(BaseModel):
    taste: str = Field(max_length=900)
    portrait: dict | None = None


@router.put("/api/profile")
def save_profile(body: Profile):
    portrait = json.dumps(body.portrait, ensure_ascii=False)
    if len(portrait) > 48_000:
        raise db.Problem("名片内容过长。")
    with db.transaction() as c:
        c.execute("""INSERT INTO profile(id,taste,portrait,onboarding_complete) VALUES(1,%s,%s::jsonb,true)
                     ON CONFLICT(id) DO UPDATE SET
                       history = CASE WHEN profile.portrait IS NOT NULL AND profile.portrait <> 'null'::jsonb
                                          AND profile.portrait IS DISTINCT FROM EXCLUDED.portrait
                                      THEN profile.history || jsonb_build_array(profile.portrait)
                                      ELSE profile.history END,
                       taste=EXCLUDED.taste, portrait=EXCLUDED.portrait, onboarding_complete=true""",
                  (body.taste.strip(), portrait))
    return {"saved": True}


@router.post("/api/profile/skip")
def skip_intro():
    with db.transaction() as conn:
        conn.execute("""INSERT INTO profile(id,taste,onboarding_complete) VALUES(1,'',true)
                     ON CONFLICT(id) DO UPDATE SET onboarding_complete=true""")
    return {"saved": True}


@lru_cache(maxsize=1)
def survey_template():
    images = {}
    def separate_image(match):
        mime, encoded = match.groups()
        key = sha256(encoded.encode()).hexdigest()[:24]
        images[key] = (mime, base64.b64decode(encoded))
        return "/initial-art/" + key

    source = re.sub(r"data:(image/[\w+.-]+);base64,([A-Za-z0-9+/=]+)", separate_image, release.read_text())
    # Reuse the accepted questionnaire, card catalogue and illustration credits.
    # Its local demo archive, navigation and review controls have no role in the reader.
    start = source.index("try{const stored=localStorage.getItem(keys)")
    end = source.index("let timer,loading,view", start)
    source = source[:start] + "Object.assign(data,__READER_CARDS__); function save(){}\n" + source[end:]
    source = source.replace("</head>", """<style>
      #app>header,#app>footer,#dock10,button[data-act="intro/name"]{display:none!important}
      main.wrap{margin-top:20px}
      </style><link rel="stylesheet" href="/first-visit.css"></head>""", 1)
    start = source.index("function go(a,replace=false){")
    end = source.index("addEventListener('popstate'", start)
    bridge = Path(__file__).with_name("survey-bridge.js").read_text()
    source = source[:start] + bridge + "\n" + source[end:]
    # Replace the prototype's clipboard import with the live first-visit screen.
    start = source.index("function doubanEntry19(){")
    end = source.index("function selectedFilters20", start)
    source = source[:start] + source[end:]
    start = source.index("function tagsScreen20(")
    end = source.index("function matchingTags20", start)
    entry = Path(__file__).with_name("survey-entry.js").read_text()
    source = source[:start] + entry + "\n" + source[end:]
    source = source.replace("function meet(){", """function meet(){
      if (view.stage === 'result' && data.portrait?.source === 'douban') {
        showShelfPortrait(data.portrait); return;
      }""")
    source = source.replace("function title18(d){", "function title18(d){if(d.source==='douban')return d.title;")
    source = source.replace("function plate(d,phrase=true){", "function plate(d,phrase=true){if(d.source==='douban')return shelfCard(d);")
    start = source.index("function showReview(t){")
    end = source.index("\n}", start) + 2
    source = source[:start] + "function showReview(){}" + source[end:]
    start = source.index("const initialVisit14=")
    source = source[:start] + """
    const revisit=new URLSearchParams(location.search).get('start')==='portrait';
    if(!revisit) data.portrait=null;
    const state={page:'meet',welcome21:!revisit,stage:revisit?(data.portrait?'result':'emptyProfile'):'works',depth:0};
    history.replaceState(state,'');
    paint(state,true);
    </script></body></html>"""
    return source, images


@router.get("/initial-art/{key}")
def art(key: str):
    item = survey_template()[1].get(key)
    if not item:
        raise db.Problem("未找到这幅插画。", 404)
    return Response(item[1], media_type=item[0], headers={"Cache-Control": "public, max-age=31536000, immutable"})


@router.get("/initial-visit.html", response_class=HTMLResponse)
def questionnaire():
    with db.transaction() as c:
        row = c.execute("SELECT portrait,history FROM profile WHERE id=1").fetchone()
    cards = {"portrait": row and row["portrait"], "portraitHistory18": row["history"] if row else []}
    stored = json.dumps(cards, ensure_ascii=True).replace("<", "\\u003c")
    return HTMLResponse(survey_template()[0].replace("__READER_CARDS__", stored, 1),
                        headers={"Cache-Control": "no-store", "Content-Security-Policy": "frame-ancestors 'self'"})
