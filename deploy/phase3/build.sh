#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
out=${1:?Pass an empty staging directory}
mkdir -p "$out"
out=$(cd "$out" && pwd)
[[ -z "$(ls -A "$out")" ]] || { echo "Staging directory must be empty." >&2; exit 1; }
cp deploy/phase2/app.py "$out/base.py"
cp deploy/phase2/vercel.json deploy/phase3/{app.py,cloud.py} server/{pyproject.toml,uv.lock} "$out/"
mkdir "$out/echoes"
cp server/echoes/{__init__,api,auth,daily,db,dialogue,douban,editorial,media,onboarding,provider,source}.py "$out/echoes/"
pnpm --dir web run build --mode phase3 --outDir "$out/public"
