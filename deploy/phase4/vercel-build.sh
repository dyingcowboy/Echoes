#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
[[ "$VERCEL_GIT_COMMIT_SHA" =~ ^[a-f0-9]{40}$ ]]
if [[ "$VERCEL_ENV" == production ]]; then
  [[ "$VERCEL_GIT_COMMIT_REF" == main ]]
  : "${ECHOES_AI_DATABASE_URL:?}" "${ECHOES_TEST_READER:?}" "${DEEPSEEK_API_KEY:?}"
else
  [[ "$VERCEL_ENV" == preview ]]
fi
export PYTHON=python3
stage=$(mktemp -d)
trap 'rm -rf "$stage"' EXIT
pnpm --dir web install --frozen-lockfile
bash deploy/phase4/build.sh "$stage"
python3 -IB deploy/phase4/package.py "$stage" --release
[[ ! -e reader_web ]]
mv "$stage/public" reader_web
for item in echoes cloud.py; do
  [[ ! -e "$item" ]]
  mv "$stage/$item" .
done
