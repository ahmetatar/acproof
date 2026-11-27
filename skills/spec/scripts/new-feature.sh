#!/usr/bin/env bash
# Creates the spec branch and the feature folder from the template.
# Usage: new-feature.sh <slug> [number]
#   new-feature.sh order-search   →  branch spec/feature-NN-order-search, folder docs/features/feature-NN-order-search
# With a PLAN.md on BASE the slug must be in it and the plan's number is used. Without one, the next
# number is the highest one seen on BASE, in the working tree and in any local or remote
# feature/spec branch, plus one. guard-pr.sh still rejects a number already used on BASE.
set -euo pipefail
. "$(dirname "$0")/../../../scripts/lib.sh"
cd "$(git rev-parse --show-toplevel 2>/dev/null)" 2>/dev/null || fw_die "not inside a git repository"
fw_load_config || fw_die "feature workflow is not installed in this repo (no .feature-workflow/config.env). Run the feature-workflow setup skill."

slug=${1:?usage: new-feature.sh <slug> [number]   e.g. order-search}
printf '%s' "$slug" | grep -qE '^[a-z0-9]+(-[a-z0-9]+)*$' \
  || fw_die "slug must be lowercase letters, digits and single hyphens (e.g. order-search), got: '$slug'"

GIT_TERMINAL_PROMPT=0 git fetch -q "$FW_REMOTE" 2>/dev/null || echo "warning: git fetch failed; numbering uses local refs only" >&2

[ -z "${2:-}" ] || printf '%s' "$2" | grep -qE '^[0-9]+$' || fw_die "number must be digits, got: '$2'"
planned=""
if fw_read "$BASE" "$FW_PLAN_PATH" >/dev/null; then
  planned=$(fw_plan_ids "$BASE" | grep -E "^feature-[0-9]+-$slug\$" | head -1 || true)
  [ -n "$planned" ] || fw_die "'$slug' is not in $FW_PLAN_PATH on $BASE. Add it to the plan through a ${FW_SPEC_PREFIX}plan PR first (plan skill)."
fi

if [ -n "$planned" ]; then
  n=$((10#$(printf '%s' "$planned" | sed -E 's/^feature-([0-9]+)-.*/\1/')))
  [ -z "${2:-}" ] || [ "$((10#$2))" = "$n" ] || fw_die "$planned has number $n in the plan, not $2"
elif [ -n "${2:-}" ]; then
  n=$((10#$2))
else
  nums=$(
    { git ls-tree --name-only "$BASE:$FW_FEATURES_DIR" 2>/dev/null || true
      ls -1 "$FW_FEATURES_DIR" 2>/dev/null || true
      git for-each-ref --format='%(refname)' refs/heads refs/remotes | sed 's#.*/##'
    } | sed -nE 's/^feature-([0-9]+)-.*/\1/p')
  last=0
  for x in $nums; do [ $((10#$x)) -gt $last ] && last=$((10#$x)); done
  n=$((last + 1))
fi

id=${planned:-$(printf 'feature-%02d-%s' "$n" "$slug")}
dir="$FW_FEATURES_DIR/$id"
git rev-parse -q --verify "$BASE^{commit}" >/dev/null || fw_die "base ref $BASE not found"
if [ -e "$dir" ] || git cat-file -e "$BASE:$dir" 2>/dev/null; then fw_die "already exists: $dir"; fi
git switch -c "$FW_SPEC_PREFIX$id" "$BASE"
# A project may override the templates in .feature-workflow/templates/feature/.
tpl=.feature-workflow/templates/feature
[ -d "$tpl" ] || tpl="$FW_HOME/skills/spec/templates"
mkdir -p "$FW_FEATURES_DIR"
cp -R "$tpl" "$dir"
find "$dir" -type f -name '*.md' | while IFS= read -r f; do
  sed "s/feature-NN-slug/$id/g; s/<feature id>/$id/g" "$f" > "$f.tmp" && mv "$f.tmp" "$f"
done

cat <<EOF
Created branch $FW_SPEC_PREFIX$id and folder $dir
Next:
  1. Fill feature-spec.md, acceptance/scenarios.md and tasks.md; set status: ready, owner, approved_at.
  2. bash .feature-workflow/bin/lint-spec.sh $id
  3. Open a PR $FW_SPEC_PREFIX$id → $FW_BASE_BRANCH and merge it.
  4. git switch -c $FW_FEATURE_PREFIX$id $BASE    # development starts here
EOF
