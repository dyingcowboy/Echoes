#!/usr/bin/env bash
# Disposable local PG17 and the actual Preview package. No Vercel/Neon/AI credentials.
set -euo pipefail
cd "$(dirname "$0")/../.."
umask 077
tmp=$(mktemp -d)
pg=""
pid=""
cleanup() {
  if [[ -n "$pid" ]]; then
    kill "$pid" 2>/dev/null || true
    wait "$pid" 2>/dev/null || true
  fi
  if [[ -n "$pg" ]]; then docker stop "$pg" >/dev/null; fi
  rm -rf "$tmp"
}
trap cleanup EXIT
unset VERCEL VERCEL_URL VERCEL_BRANCH_URL ECHOES_TEST_DATABASE_URL DEEPSEEK_API_KEY DATABASE_URL
export PYTHONPATH=server:. PYTHONDONTWRITEBYTECODE=1
python_bin=${PYTHON:-.venv/bin/python}
# Optional empty output directory keeps the exact package exercised below.
pkg=${1:-"$tmp/pkg"}
bash deploy/phase4/build.sh "$pkg"
# Compare the distributed entry point, scripts, styles and static files byte for byte.
# Only the questionnaire artwork is served by Python instead of the local static directory.
pnpm --dir web run build --outDir "$tmp/local"
diff -qr -x initial-art "$tmp/local" "$pkg/public"
"$python_bin" -IB server/tests/preview_package.py "$pkg" --phase4
for suite in intro-transfer reader talk thought-flow issue-shelf; do
  NODE_PATH="$PWD/web/node_modules" node "server/tests/$suite.cjs" "$pkg/public"
done
NODE_PATH="$PWD/web/node_modules" node server/tests/mobile-magazine.cjs "$pkg/public" --invited
NODE_PATH="$PWD/web/node_modules" node server/tests/preread.cjs "$pkg/public" --cloud
pg=$(docker run -d --rm -e POSTGRES_DB=echoes_phase2 -e POSTGRES_HOST_AUTH_METHOD=trust \
    -p 127.0.0.1::5432 postgres:17-alpine)
for i in {1..40}; do
  docker exec "$pg" pg_isready -h 127.0.0.1 -U postgres -d echoes_phase2 >/dev/null 2>&1 && break
  sleep 0.5
done
addr=$(docker port "$pg" 5432/tcp)
export ECHOES_MIGRATION_DSN="postgresql://postgres@$addr/echoes_phase2"
"$python_bin" -m deploy.phase3.migrate
"$python_bin" -m deploy.phase4.migrate
"$python_bin" -m deploy.phase4.migrate
DATABASE_URL="postgresql://echoes_preview@$addr/echoes_phase2" "$python_bin" server/tests/invited_access.py
unset ECHOES_MIGRATION_DSN
VERCEL_ENV=preview ECHOES_AI_DATABASE_URL="postgresql://echoes_preview@$addr/echoes_phase2" \
  "$python_bin" -IBu - "$tmp" "$pkg" <<'PY' &
import json, os, secrets, sys
from pathlib import Path
import bcrypt, uvicorn
tmp = Path(sys.argv[1])
root = Path(sys.argv[2]).resolve()
sys.path.insert(0,str(root))
password = secrets.token_hex(16)
(tmp/'reader').write_text(json.dumps(dict(username='owner',password=password)))
os.environ['ECHOES_TEST_READER']='owner '+bcrypt.hashpw(password.encode(),bcrypt.gensalt(5)).decode()
from app import app
import phase3
from echoes import douban
from fastapi.staticfiles import StaticFiles
def fake_marks(account):
    assert account == 'sample_reader'
    return [dict(title='未选的作品', status='看过', medium='movie'),
            dict(title='测试唱片', status='想听', medium='music')]
douban.public_marks=fake_marks
static=StaticFiles(directory=root/'public',html=True)
def fake_stream(instruction, text, kind, **kwargs):
    assert kind == "dialogue" and kwargs["json_output"]
    data = json.loads(text)
    candidate = None
    if data["本次问题"] == "后来我又回到了车站":
        candidate = dict(score=2, thought="车站的两次重逢", reader_quotes=["从手记接着聊","后来我又回到了车站"])
    yield '{"answer":"测试'
    yield '回答","connection":' + json.dumps(candidate) + '}'
phase3.ai.stream=fake_stream
import runpy
runpy.run_path("server/tests/invited_publications.py")
async def local(scope,receive,send):
    if scope["type"]=="http" and not (scope["path"].startswith('/api/') or scope["path"] in ("/initial-visit.html","/health")):
        return await static(scope,receive,send)
    return await app(scope,receive,send)
uvicorn.run(local,host="127.0.0.1",port=18769,access_log=False)
PY
pid=$!
for i in {1..40}; do
  kill -0 "$pid"
  if [[ -f "$tmp/reader" ]] && curl --noproxy '*' -fsS http://127.0.0.1:18769/health >/dev/null 2>&1; then break; fi
  sleep .25
done
kill -0 "$pid"
NODE_PATH="$PWD/web/node_modules" node server/tests/invited-preview.cjs "$tmp/reader"
NODE_PATH="$PWD/web/node_modules" node server/tests/invited-editions.cjs "$tmp/reader"
"$python_bin" server/tests/invited_bulletins.py "$addr"
