#!/usr/bin/env bash
# Read-only job. Require a Vercel receipt and Preview protection before sending a QA login.
set -euo pipefail
[[ "$DEPLOYED" =~ ^[a-f0-9]{40}$ ]] || { echo "Invalid release precondition (line $LINENO)" >&2; exit 1; }
for attempt in {1..36}; do
  status=$(gh api "repos/$GITHUB_REPOSITORY/commits/$DEPLOYED/statuses" --jq \
    '[.[] | select(.context == "Vercel" and .creator.login == "vercel[bot]" and (.target_url | startswith("https://vercel.com/echoes23/echoes/")))] | first | .state // "pending"')
  case "$status" in
    success) break ;;
    error|failure) echo "::error::Vercel rejected $DEPLOYED"; exit 1 ;;
  esac
  sleep 8
done
[[ "$status" == success ]] || { echo "::error::No successful Vercel receipt"; exit 1; }
current=$(gh api "repos/$GITHUB_REPOSITORY/git/ref/heads/codex/echoes-preview" --jq '.object.sha')
[[ "$current" == "$DEPLOYED" ]] || { echo "Invalid release precondition (line $LINENO)" >&2; exit 1; }
target="https://echoes-git-codex-echoes-preview-echoes23.vercel.app/"
code=$(curl -sS --max-time 20 --retry 2 -o /dev/null -w '%{http_code}' "$target")
[[ "$code" == 302 ]] || { echo "::error::Unexpected anonymous status $code on $target"; exit 1; }
echo "[Protected Preview]($target) · $DEPLOYED · Vercel success · anonymous $code" >> "$GITHUB_STEP_SUMMARY"
git fetch --no-tags --depth=1 origin refs/heads/codex/echoes-preview
test "$(git rev-parse FETCH_HEAD)" = "$DEPLOYED"
source_sha=$(git show "$DEPLOYED:echoes/source.sha")
[[ "$source_sha" =~ ^[a-f0-9]{40}$ ]] || { echo "Invalid release precondition (line $LINENO)" >&2; exit 1; }
case "$1" in
  baseline) ;;
  candidate)
    test "$source_sha" = "$GITHUB_SHA"
    subject=$(git log -1 --format=%s "$source_sha")
    if [[ "$subject" == '[preview-only]'* ]]; then
      echo "Preview only. Production was excluded from this release." >> "$GITHUB_STEP_SUMMARY"
    else
      echo "production=true" >> "$GITHUB_OUTPUT"
    fi
    ;;
  restored) test "$source_sha" = "$PREVIOUS_SOURCE" ;;
  *) exit 2 ;;
esac
echo "source=$source_sha" >> "$GITHUB_OUTPUT"
