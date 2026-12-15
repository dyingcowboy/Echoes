#!/usr/bin/env bash
# Only called for a confirmed regression after publishing a *new* package.
set -euo pipefail
cd "$(dirname "$0")/../.."
target=refs/heads/codex/echoes-preview
for sha in "$GITHUB_SHA" "$DEPLOYED" "$PREVIOUS" "$PREVIOUS_SOURCE"; do
  [[ "$sha" =~ ^[a-f0-9]{40}$ ]] || { echo "Invalid release precondition (line $LINENO)" >&2; exit 1; }
done
[[ "$(git rev-parse HEAD)" == "$GITHUB_SHA" && "$PREVIOUS" != "$DEPLOYED" ]] || { echo "Invalid release precondition (line $LINENO)" >&2; exit 1; }
[[ "$(git show -s --format=%P "$DEPLOYED")" == "$PREVIOUS" ]] || { echo "Invalid release precondition (line $LINENO)" >&2; exit 1; }
[[ "$(git show "$DEPLOYED:echoes/source.sha")" == "$GITHUB_SHA" ]] || { echo "Invalid release precondition (line $LINENO)" >&2; exit 1; }
[[ "$(git show "$PREVIOUS:echoes/source.sha")" == "$PREVIOUS_SOURCE" ]] || { echo "Invalid release precondition (line $LINENO)" >&2; exit 1; }
git merge-base --is-ancestor "$PREVIOUS_SOURCE" "$GITHUB_SHA"
git diff --quiet "$PREVIOUS_SOURCE" "$GITHUB_SHA" -- deploy/phase4/schema.sha256 || {
  echo 'Schema changed. Review data compatibility before restoring.' >&2; exit 1;
}
git show "$PREVIOUS:vercel.json" | cmp - deploy/phase2/vercel.json
tree=$(git rev-parse "$PREVIOUS^{tree}")
restored=$(git -c user.name='github-actions[bot]' \
  -c user.email='41898282+github-actions[bot]@users.noreply.github.com' \
  commit-tree "$tree" -p "$DEPLOYED" -m "Restore verified Preview $PREVIOUS from $PREVIOUS_SOURCE")
remote=$(git ls-remote --refs origin refs/heads/main "$target")
[[ "$(awk '$2=="refs/heads/main"{print $1}' <<<"$remote")" == "$GITHUB_SHA" &&
   "$(awk -v ref="$target" '$2==ref{print $1}' <<<"$remote")" == "$DEPLOYED" ]] || {
  echo 'Main or Preview moved. No rollback.' >&2; exit 1;
}
git push origin "$restored:$target"
echo "commit=$restored" >> "$GITHUB_OUTPUT"
echo "Restored $PREVIOUS as $restored. Failed release $DEPLOYED still requires a source fix."
