#!/usr/bin/env bash
# Read local refs only. Run git fetch origin first when checking a release.
set -euo pipefail
cd "$(dirname "$0")/.."
preview=codex/echoes-preview
for branch in main "$preview"; do
  if ! git rev-parse --verify --quiet "origin/$branch" >/dev/null; then
    echo "缺少 origin/$branch，请先获取远端记录。" >&2
    exit 1
  fi
done

compare() {
  local left=$1 right=$2 ahead behind
  read -r ahead behind < <(git rev-list --left-right --count "$left...$right")
  printf '%s (%s) 相对 %s (%s)  领先 %s  落后 %s\n' "$left" "$(git rev-parse --short "$left")" \
    "$right" "$(git rev-parse --short "$right")" "$ahead" "$behind"
}

git status -sb -uall
compare HEAD origin/main
compare main origin/main
if git show-ref --verify --quiet "refs/heads/$preview"; then
  compare "$preview" "origin/$preview"
fi
# Use the merge base so an unrelated change on main does not trigger a review here.
risk=$(git diff --name-only origin/main...HEAD -- .github/workflows deploy \
  'server/echoes/*.sql' server/echoes/{api,auth,rooms,db,provider,bulletin,preread,memory,source_checks}.py)
if [[ -n "$risk" ]]; then
  echo "合入前独立审查，基线 $(git merge-base origin/main HEAD)，候选 $(git rev-parse HEAD)"
  printf '%s\n' "$risk"
fi
echo '已按提交合入的任务工作树，交给原会话确认是否仍在使用'
git for-each-ref --merged=main --format='%(if)%(worktreepath)%(then)%(refname:short)%(end)' refs/heads/codex/ |
  awk -v current="$(git branch --show-current)" -v preview="$preview" 'NF && $0!=current && $0!=preview'
echo "最近部署包 $(git log -1 --format='%h %s' "origin/$preview")"
echo "未按提交记录合入 main 的工作树（不含部署包）"
while IFS= read -r ref; do
  [[ "$ref" != "$preview" ]] || continue
  compare "$ref" main
  git cherry main "$ref" | awk '/^-/ {same++} /^\+/ {new++}
    END {printf "  普通提交中 %d 个补丁已存在，%d 个待核对。合并提交另查。\n", same, new}'
done < <(git for-each-ref --no-merged=main --format='%(if)%(worktreepath)%(then)%(refname:short)%(end)' refs/heads | sed '/^$/d')

# The package includes the exact source SHA, even when Web assets are unchanged.
if [[ $# == 1 ]]; then
  [[ -d "$1" ]] || { echo "请传入已构建的邀请版目录。" >&2; exit 1; }
  published=$(mktemp -d)
  trap 'rm -rf "$published"' EXIT
  git archive "origin/$preview" | tar -xf - -C "$published"
  diff -qr "$published" "$1"
  echo '本次构建的文件与远端部署包一致。'
fi
