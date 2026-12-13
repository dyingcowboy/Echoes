#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
out=${1:?Pass a new, empty staging directory}
mkdir -p "$out"
out=$(cd "$out" && pwd)
[[ -z "$(ls -A "$out")" ]] || { echo "Staging directory must be empty." >&2; exit 1; }
cp deploy/phase2/{app.py,vercel.json} server/{pyproject.toml,uv.lock} "$out/"
mkdir "$out/echoes"
cp server/echoes/*.py "$out/echoes/"
pnpm --dir web run build --mode phase2 --outDir "$out/public"
