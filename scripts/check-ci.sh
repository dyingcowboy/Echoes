#!/usr/bin/env bash
# Always use a disposable database, even on a developer's machine.
set -euo pipefail
cd "$(dirname "$0")/.."
unset DATABASE_URL PGPASSWORD DEEPSEEK_API_KEY ECHOES_AI_DATABASE_URL ECHOES_TEST_DATABASE_URL
pg=$(docker run -d --rm -p 127.0.0.1::5432 -e POSTGRES_HOST_AUTH_METHOD=trust postgres:17-alpine)
trap 'docker stop "$pg" >/dev/null' EXIT
for i in {1..60}; do
  if docker exec "$pg" pg_isready -h 127.0.0.1 -U postgres >/dev/null 2>&1; then break; fi
  sleep 0.5
done
docker exec "$pg" pg_isready -h 127.0.0.1 -U postgres
addr=$(docker port "$pg" 5432/tcp)
[[ "$addr" == 127.0.0.1:* ]]
export DATABASE_URL="postgresql://postgres@$addr/postgres"
if [[ ${1:-full} == backend ]]; then
  PYTHONPATH=server .venv/bin/python -m unittest discover -s server/tests -v
  exit 0
fi
ECHOES_CHECK_BROWSER=1 bash scripts/dev-local.sh check --use-installed
