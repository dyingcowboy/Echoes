#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
out=${1:?Pass an empty staging directory}
mkdir -p "$out"
out=$(cd "$out" && pwd)
[[ -z "$(ls -A "$out")" ]] || { echo "Staging directory must be empty." >&2; exit 1; }
"${PYTHON:-.venv/bin/python}" -B -c 'import sys
from pathlib import Path
from deploy.phase4.package import stage_backend
stage_backend(Path(sys.argv[1]))' "$out"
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
