#!/usr/bin/env bash
# Frozen demos use their original servers and clients, never the current product.
set -euo pipefail
cd "$(dirname "$0")/.."
case "$1" in phase2|phase3) ;; *) exit 2;; esac
out=${2:?Pass an empty output directory}
mkdir -p "$out"
out=$(cd "$out" && pwd)
archive=$(mktemp -d)
trap 'rm -rf "$archive"' EXIT
git archive 4767dfe5a89973283a3639c44f0a352c6adcfbb4 deploy server web prototype/press | tar -x -C "$archive"
pnpm --dir "$archive/web" install --frozen-lockfile
bash "$archive/deploy/$1/build.sh" "$out"
