#!/usr/bin/env bash
# Creates the spec/plan branch from BASE and, on first use, INTENT.md and PLAN.md from the templates.
# Usage: start-plan.sh [intent-file]     intent-file: copied verbatim into a new INTENT.md (in English; translate first)
set -euo pipefail
. "$(dirname "$0")/../../../scripts/lib.sh"
cd "$(git rev-parse --show-toplevel 2>/dev/null)" 2>/dev/null || fw_die "not inside a git repository"
fw_load_config || fw_die "feature workflow is not installed in this repo (no .feature-workflow/config.env). Run the feature-workflow setup skill."

src=${1:-}
[ -z "$src" ] || [ -s "$src" ] || fw_die "intent file not found or empty: $src"
GIT_TERMINAL_PROMPT=0 git fetch -q "$FW_REMOTE" 2>/dev/null || echo "warning: git fetch failed; using local refs" >&2
git rev-parse -q --verify "$BASE^{commit}" >/dev/null || fw_die "base ref $BASE not found"

branch="${FW_SPEC_PREFIX}plan"
if [ "$(fw_current_branch)" != "$branch" ]; then
  git rev-parse -q --verify "refs/heads/$branch" >/dev/null && fw_die "branch $branch already exists; switch to it or delete it"
  git switch -c "$branch" "$BASE"
fi

tpl="$FW_HOME/skills/plan/templates"
mkdir -p "$FW_FEATURES_DIR"
if [ ! -e "$FW_INTENT_PATH" ]; then
  if [ -n "$src" ]; then
    { sed '/^<the human/d' "$tpl/INTENT.md"; cat "$src"; } > "$FW_INTENT_PATH"
  else
    cp "$tpl/INTENT.md" "$FW_INTENT_PATH"
  fi
elif [ -n "$src" ]; then
  fw_die "$FW_INTENT_PATH already exists; edit it on $branch instead of passing a file"
fi
[ -e "$FW_PLAN_PATH" ] || cp "$tpl/PLAN.md" "$FW_PLAN_PATH"

cat <<MSG
On branch $branch with $FW_INTENT_PATH and $FW_PLAN_PATH
Next:
  1. Write the plan from the intent; list "what" gaps under Open questions.
  2. bash .feature-workflow/bin/lint-plan.sh
  3. The human answers the questions and sets status: ready, owner, approved_at. PR $branch → $FW_BASE_BRANCH.
MSG
