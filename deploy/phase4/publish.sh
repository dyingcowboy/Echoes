#!/usr/bin/env bash
# The caller supplies the main SHA and the Preview tip captured before download.
set -euo pipefail
cd "$(dirname "$0")/../.."
pkg=$(cd "${1:?package}" && pwd -P)
source_sha=${2:?source SHA}
previous=${3:?previous Preview SHA}
mode=${4:---dry-run}
target=refs/heads/codex/echoes-preview
[[ "$source_sha" =~ ^[0-9a-f]{40}$ && "$previous" =~ ^[0-9a-f]{40}$ ]] || { echo "Invalid release precondition (line $LINENO)" >&2; exit 1; }
[[ "$mode" == --dry-run || "$mode" == --publish ]] || { echo "Invalid release precondition (line $LINENO)" >&2; exit 1; }
[[ "$(git rev-parse HEAD)" == "$source_sha" ]] || { echo "Invalid release precondition (line $LINENO)" >&2; exit 1; }
python3 -I deploy/phase4/package.py "$pkg" --release

# Build the Git tree without checking out the deployment branch or modifying the source index.
tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT
gitdir=$(git rev-parse --absolute-git-dir)
tree=$(
  cd "$pkg"
  export GIT_DIR="$gitdir" GIT_WORK_TREE="$pkg" GIT_INDEX_FILE="$tmp/index"
  git read-tree --empty
  git -c core.autocrlf=false add -f --all -- .
  git write-tree
)
git fetch --no-tags --depth=1 origin "$target"
[[ "$(git rev-parse FETCH_HEAD)" == "$previous" ]] || { echo "Preview changed during this run" >&2; exit 1; }
git diff --stat "$previous" "$tree"
# Do not print lines from generated HTML or minified assets into the release log.
git diff --check "$previous" "$tree" -- '*.py' 'vercel.json'
remote=$(git ls-remote --refs origin refs/heads/main "$target")
if [[ "$(awk '$2=="refs/heads/main"{print $1}' <<<"$remote")" != "$source_sha" ||
      "$(awk -v ref="$target" '$2==ref{print $1}' <<<"$remote")" != "$previous" ]]; then
  echo "Stale main or Preview. Start a new run." >&2
  exit 1
fi
echo "Source $source_sha · package tree $tree · previous $previous"
if [[ "$(git rev-parse "$previous^{tree}")" == "$tree" ]]; then
  echo "Identical package, no push."
  deployed=$previous
elif [[ "$mode" == --dry-run ]]; then
  echo "Dry run, no push."
  exit 0
else
  deployed=$(git -c user.name='github-actions[bot]' \
    -c user.email='41898282+github-actions[bot]@users.noreply.github.com' \
    commit-tree "$tree" -p "$previous" -m "Preview from $source_sha")
  # Fast-forward only. A competing push after the last check fails here.
  git push origin "$deployed:$target"
fi
echo "Preview commit $deployed"
if [[ -n "${GITHUB_OUTPUT:-}" ]]; then echo "commit=$deployed" >> "$GITHUB_OUTPUT"; fi
