#!/usr/bin/env bash
# Read one bounded window of Preview logs without persisting raw records.
set -euo pipefail
cd "$(dirname "$0")/.."
export NODE_USE_ENV_PROXY=1
vercel logs runtime --project echoes --scope echoes23 --environment preview \
  --since 30m --limit 1000 --query echoes_quality --json | python3 -I server/echoes/quality.py
