"""Select evidence locally; only selected records enter an explicitly requested model call."""
import re
from uuid import uuid4
from . import db


def terms(text):
    plain=text.lower()
    grams=set(re.findall(r"[a-z0-9]{2,}",plain))
    for word in re.findall(r"[\u3400-\u9fff]+",plain):
        grams.update(word[i:i+2] for i in range(len(word)-1))
    return grams-{"什么","怎样","这个","我的","是否","如何","可以","一下","之前","有没"}


def evidence(conn,question,anchor=None):
    query=terms(question)
    visits=db.shelf(conn)
    notes=db.rows(conn,"SELECT * FROM notes ORDER BY saved_at DESC")
    def take(records,fields,anchor_field,distinct=False):
        ranked=[]
        for rec in records:
            vocabulary=terms(" ".join(str(rec.get(f) or "") for f in fields))
            score=len(query&vocabulary)
            if anchor and rec.get(anchor_field)==anchor:
                score+=5
            if score:
                ranked.append((score,rec))
        ranked.sort(key=lambda x:-x[0])
        out=[]
        for _,rec in ranked:
            if distinct and any(r["article_id"]==rec["article_id"] for r in out):
                continue
            out.append(rec)
            if len(out)==2:
                break
        return out
    return take(visits,("title","original","translation","questions"),"id",True),take(notes,("body",),"paragraph_id")


def transcript(conn,turn):
    record=db.one(conn,"SELECT * FROM conversations WHERE id=%s",(turn,))
    record["paragraphs"]=db.rows(conn,"""SELECT p.id,p.revision_id AS revision,p.original,r.title,a.url
      FROM turn_paragraphs t JOIN paragraphs p ON t.paragraph_id=p.id JOIN revisions r ON r.id=p.revision_id
      JOIN articles a ON a.id=r.article_id WHERE t.turn_id=%s ORDER BY r.title""",(turn,))
    record["notes"]=db.rows(conn,"SELECT n.id,n.body FROM turn_notes t JOIN notes n ON n.id=t.note_id WHERE t.turn_id=%s",(turn,))
    saved=conn.execute("SELECT note_id FROM saved_turns WHERE turn_id=%s",(turn,)).fetchone()
    record["saved_note"]=saved["note_id"] if saved else None
    return record


def keep_turn(conn,turn):
    record=transcript(conn,turn)
    if record["saved_note"]:
        return record["saved_note"]
    if len(record["paragraphs"])<2:
        raise db.Problem("需要两篇可回查的材料，才能保存这条联想。")
    note=str(uuid4())
    db.save_note(conn,note,None,record["answer"])
    inserted=conn.execute("INSERT INTO saved_turns VALUES(%s,%s) ON CONFLICT(turn_id) DO NOTHING RETURNING note_id",(turn,note)).fetchone()
    if not inserted:
        conn.execute("DELETE FROM notes WHERE id=%s",(note,))
        return db.one(conn,"SELECT note_id FROM saved_turns WHERE turn_id=%s",(turn,))["note_id"]
    return note
