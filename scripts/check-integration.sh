#!/usr/bin/env bash
# Read local refs only. Run git fetch origin first when checking a release.
set -euo pipefail
cd "$(dirname "$0")/.."
git rev-parse --verify --quiet origin/main >/dev/null || { echo '请先获取 origin/main'; exit 1; }

compare() {
  local left=$1 right=$2 ahead behind
  read -r ahead behind < <(git rev-list --left-right --count "$left...$right")
  printf '%s (%s) 相对 %s (%s)  领先 %s  落后 %s\n' "$left" "$(git rev-parse --short "$left")" \
    "$right" "$(git rev-parse --short "$right")" "$ahead" "$behind"
}

git status -sb -uall
compare HEAD origin/main
compare main origin/main
case "$*" in
  --candidate)
    pending=$(git status --porcelain -uall)
    [[ -z "$pending" ]] || { echo '候选有未提交改动，先核对工作区'; exit 1; }
    for ref in main origin/main; do
      git merge-base --is-ancestor "$ref" HEAD || {
        echo "候选缺少 $ref 的提交，先在任务分支整合并复测"
        exit 1
      }
    done
    ;;
  "") ;;
  *) echo "用法: bash scripts/check-integration.sh [--candidate]" >&2; exit 2 ;;
esac

# Use the merge base so an unrelated change on main does not trigger a review here.
base=$(git merge-base --all origin/main HEAD)
if [[ "$base" == *$'\n'* ]]; then
  echo '存在多个共同祖先，先比较两端文件，整合后再确认审查范围'
  base=origin/main
fi
risk=$(git diff --name-only "$base" HEAD -- .github/workflows deploy vercel.json app.py .vercelignore \
  'server/echoes/*.sql' server/echoes/{api,auth,rooms,db,provider,bulletin,preread,memory,source_checks,runtime,superagent,research}.py)
if [[ -n "$risk" ]]; then
  echo "合入前独立审查，基线 ${base}，候选 $(git rev-parse HEAD)"
  printf '%s\n' "$risk"
fi
echo '已按提交合入的任务工作树，交给原会话确认是否仍在使用'
git for-each-ref --merged=main --format='%(if)%(worktreepath)%(then)%(refname:short)%(end)' refs/heads/codex/ |
  awk -v current="$(git branch --show-current)" 'NF && $0!=current'
echo "未按提交记录合入 main 的本地任务分支"
while IFS= read -r ref; do
  [[ "$ref" != codex/echoes-preview ]] || continue  # Legacy artifacts have unrelated history.
  compare "$ref" main
  git cherry main "$ref" | awk '/^-/ {same++} /^\+/ {new++}
    END {printf "  普通提交中 %d 个补丁已存在，%d 个待核对。合并提交另查。\n", same, new}'
done < <(git for-each-ref --no-merged=main --format='%(refname:short)' refs/heads/codex/)
