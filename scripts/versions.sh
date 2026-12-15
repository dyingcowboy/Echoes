#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
export NODE_USE_ENV_PROXY=1
exec vercel env run -e development --project echoes --scope echoes23 -- python3 -I deploy/phase4/verify.py --versions
