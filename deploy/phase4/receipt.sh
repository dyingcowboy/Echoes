#!/usr/bin/env bash
# Check the exact Production commit after a successful Vercel deployment.
set -euo pipefail
[[ "$GITHUB_SHA" =~ ^[a-f0-9]{40}$ ]] || { echo "Invalid release precondition (line $LINENO)" >&2; exit 1; }
for attempt in {1..36}; do
  status=$(gh api "repos/$GITHUB_REPOSITORY/commits/$GITHUB_SHA/statuses" --jq \
    '[.[] | select(.context == "Vercel" and .creator.login == "vercel[bot]" and (.target_url | startswith("https://vercel.com/echoes23/echoes/")))] | first | .state // "pending"')
  case "$status" in
    success) break ;;
    error|failure) echo "::error::Vercel rejected $GITHUB_SHA"; exit 1 ;;
  esac
  sleep 8
done
[[ "$status" == success ]] || { echo "::error::No successful Vercel receipt"; exit 1; }
current=$(gh api "repos/$GITHUB_REPOSITORY/git/ref/heads/main" --jq '.object.sha')
[[ "$current" == "$GITHUB_SHA" ]] || { echo "::error::main has moved, skip stale verification"; exit 1; }
echo "Vercel success for $GITHUB_SHA" >> "$GITHUB_STEP_SUMMARY"
[[ ${1:-verify} == ready ]] || exit 0
for attempt in {1..12}; do
  if curl -fsS --max-time 5 https://echoesroom.vercel.app/health |
    jq -e --arg sha "$GITHUB_SHA" '.mode == "production" and .source == $sha and .package == $sha and (.deployment | length > 0)' >/dev/null; then
    echo "::notice::可以试用 https://echoesroom.vercel.app/ （${GITHUB_SHA}），其余检查仍在进行"
    echo "[可以试用](https://echoesroom.vercel.app/) · 其余检查仍在进行" >> "$GITHUB_STEP_SUMMARY"
    exit 0
  fi
  sleep 3
done
echo "::error::Production version mismatch"
exit 1
