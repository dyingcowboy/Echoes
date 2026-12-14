#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
out=${1:?Pass an empty staging directory}
mkdir -p "$out"
out=$(cd "$out" && pwd)
[[ -z "$(ls -A "$out")" ]] || { echo "Staging directory must be empty." >&2; exit 1; }
cp deploy/phase2/app.py "$out/base.py"
cp deploy/phase3/app.py "$out/phase3.py"
cp deploy/phase2/vercel.json deploy/phase4/app.py deploy/phase3/cloud.py server/{pyproject.toml,uv.lock} "$out/"
mkdir "$out/echoes"
cp server/echoes/{__init__,api,auth,companion,daily,db,dialogue,douban,editorial,media,onboarding,provider,rooms,source}.py "$out/echoes/"
cp server/echoes/{agent,bulletin,channels,discovery,mcp_client,memory,preread,runtime,skills,source_checks}.py "$out/echoes/"
cp server/echoes/first-pairs.json "$out/echoes/"
pnpm --dir web run build --mode phase4 --outDir "$out/public"
# Only the rendered questionnaire and its illustrations, never the release archive.
PYTHONPATH=server "${PYTHON:-.venv/bin/python}" -B - "$out" <<'PY'
import sys
from pathlib import Path
from echoes.onboarding import survey_template
out = Path(sys.argv[1])
html, images = survey_template()
assert html.count('__READER_CARDS__') == 1
art = out / "public/initial-art"
art.mkdir()
for key, (mime, raw) in images.items():
    if key not in html:
        continue
    name = key + {"image/png":".png", "image/jpeg":".jpg"}[mime]
    html = html.replace('/initial-art/' + key, '/initial-art/' + name)
    (art/name).write_bytes(raw)
(out / "echoes/initial.html").write_text(html)
PY
