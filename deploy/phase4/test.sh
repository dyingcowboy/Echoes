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
diff -qr -x initial-art "$tmp/local" "$pkg/reader_web"
"$python_bin" -IB deploy/phase4/package.py "$pkg"
"$python_bin" -IB server/tests/preview_delivery.py "$pkg"
"$python_bin" -IB server/tests/preview_package.py "$pkg"
"$python_bin" -IB server/tests/preview_package.py "$pkg" --production
"$python_bin" -IB server/tests/preview_package.py "$pkg" --wrong-ref
case "${2:-full}" in
  visual|backend)
    NODE_PATH="$PWD/web/node_modules" node server/tests/reader.cjs "$pkg/reader_web"
    exit 0 ;;
esac
for suite in intro-transfer reader talk thought-flow issue-shelf; do
  NODE_PATH="$PWD/web/node_modules" node "server/tests/$suite.cjs" "$pkg/reader_web"
done
NODE_PATH="$PWD/web/node_modules" node server/tests/mobile-magazine.cjs "$pkg/reader_web" --invited
NODE_PATH="$PWD/web/node_modules" node server/tests/preread.cjs "$pkg/reader_web" --cloud
if [[ ${2:-full} == web ]]; then
  for suite in physical-editions living-study; do
    NODE_PATH="$PWD/web/node_modules" node "server/tests/$suite.cjs" "$tmp/local"
  done
  exit 0
fi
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
"$python_bin" -m deploy.phase4.migrate --archives-only
"$python_bin" -m deploy.phase4.migrate --monitor-only
"$python_bin" server/tests/invited_runtime.py "$addr"
DATABASE_URL="postgresql://echoes_preview@$addr/echoes_phase2" "$python_bin" server/tests/invited_access.py
"$python_bin" server/tests/guest_access.py "$addr"
unset ECHOES_MIGRATION_DSN
docker exec "$pg" createdb -U postgres echoes_parity
unset VERCEL_ENV ECHOES_PHASE2 ECHOES_INVITED_PREVIEW ECHOES_READING_TABLES ECHOES_TEST_READER
for runtime in preview local; do
  rm -f "$tmp/reader" "$tmp/port"
  if [[ "$runtime" == preview ]]; then
    export VERCEL_ENV=preview ECHOES_AI_DATABASE_URL="postgresql://echoes_preview@$addr/echoes_phase2"
    root=$pkg
  else
    unset VERCEL_ENV ECHOES_AI_DATABASE_URL
    export DATABASE_URL="postgresql://postgres@$addr/echoes_parity" ECHOES_WEB_DIST="$tmp/local"
    root=server
  fi
  "$python_bin" -IBu server/tests/journey_server.py "$tmp" "$root" &
  pid=$!
  ready=false
  for i in {1..40}; do
    kill -0 "$pid"
    if [[ -s "$tmp/port" ]]; then
      ECHOES_JOURNEY_PORT=$(cat "$tmp/port")
      export ECHOES_JOURNEY_PORT
      if curl --noproxy '*' -fsS --max-time 1 "http://127.0.0.1:$ECHOES_JOURNEY_PORT/health" >/dev/null 2>&1; then
        ready=true
        break
      fi
    fi
    sleep .25
  done
  "$ready" || { echo "Journey server failed to start." >&2; exit 1; }
  kill -0 "$pid"
  if [[ "$runtime" == preview ]]; then
    NODE_PATH="$PWD/web/node_modules" node server/tests/invited-preview.cjs "$tmp/reader"
    "$python_bin" server/tests/invited_bulletins.py "$addr"
  fi
  NODE_PATH="$PWD/web/node_modules" node server/tests/product-journey.cjs "$tmp/reader" "$runtime" "$python_bin" "$addr"
  kill "$pid"
  wait "$pid" || true
  pid=""
done
# Exercise migrations before requiring a reviewed schema digest.
"$python_bin" -IB deploy/phase4/package.py "$pkg" --release
