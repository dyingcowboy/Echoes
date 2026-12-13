#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

mode=${1:-start}
case "$mode" in
  start|check) ;;
  *) echo "用法：bash scripts/dev-local.sh [start|check]" >&2; exit 2 ;;
esac

if [[ "$mode" == start ]] && curl -fsS --max-time 1 http://127.0.0.1:8765/health 2>/dev/null | python3 -c 'import json,sys; sys.exit(json.load(sys.stdin).get("service") != "echoes")' 2>/dev/null; then
  echo "回响已在本机运行：http://127.0.0.1:8765"
  exit 0
fi

UV_PROJECT_ENVIRONMENT="$PWD/.venv" uv sync --project server --locked --no-install-project
pnpm --dir web install --frozen-lockfile

if [[ "$mode" == check ]]; then
  check_build=$(mktemp -d)
  trap 'rm -rf -- "$check_build"' EXIT
  pnpm --dir web run build --outDir "$check_build/dist"
  .venv/bin/python -m compileall -q server/echoes
  if [[ -z "${DATABASE_URL:-}" && -f .env.echoes-db ]] && docker compose exec -T db pg_isready -U echoes >/dev/null 2>&1; then
    export DATABASE_URL=postgresql://echoes@127.0.0.1:55432/echoes
    export PGPASSWORD
    PGPASSWORD=$(cat .env.echoes-db)
  fi
  PYTHONPATH=server .venv/bin/python -m unittest discover -s server/tests -v
  NODE_PATH="$PWD/web/node_modules" node server/tests/mobile-magazine.cjs "$check_build/dist"
  NODE_PATH="$PWD/web/node_modules" node server/tests/reader.cjs "$check_build/dist"
  NODE_PATH="$PWD/web/node_modules" node server/tests/talk.cjs "$check_build/dist"
  NODE_PATH="$PWD/web/node_modules" node server/tests/survey-modes.cjs
  for suite in room entry tags study thoughts shelf; do
    NODE_PATH="$PWD/web/node_modules" node "releases/0.24/tests/$suite.cjs"
  done
  exit 0
fi

pnpm --dir web run build
if ! docker info >/dev/null 2>&1; then
  echo "请先启动 Docker Desktop，再运行这条命令。" >&2
  exit 1
fi

# 原子发布密码文件，让重复启动共用同一份数据库凭据。
password_file=.env.echoes-db
if [[ ! -f "$password_file" ]]; then
  temp_password=$(mktemp "$password_file.XXXXXX")
  trap 'rm -f "$temp_password"' EXIT
  .venv/bin/python -c 'import secrets; print(secrets.token_hex(32))' > "$temp_password"
  ln "$temp_password" "$password_file" || [[ -f "$password_file" ]]
  rm -f "$temp_password"
  trap - EXIT
fi

docker compose up -d --wait db
export PGPASSWORD
PGPASSWORD=$(cat "$password_file")
export DATABASE_URL=postgresql://echoes@127.0.0.1:55432/echoes
exec .venv/bin/python -m uvicorn echoes.api:app --app-dir server --host 127.0.0.1 --port 8765
