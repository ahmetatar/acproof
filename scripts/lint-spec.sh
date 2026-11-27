#!/usr/bin/env bash
# Checks that a feature folder is complete enough to build against.
# Usage: lint-spec.sh <feature-id> [git-ref]     (no ref: reads the working tree)
#   - always: frontmatter id matches the folder, status is draft|ready|done; with a PLAN.md, a
#     feature that is not done is listed in it; a ready spec needs a ready plan and a ready or done spec
#     for each plan dependency
#   - ready/done: owner and approved_at set; every AC has a scenario with a test file;
#     an e2e AC (scenario Type or the AC row's Verification column, not its text) needs the project's
#     .claude/skills/verify/SKILL.md; every task has Verify and Covers AC; Depends on names
#     only earlier tasks; every AC is covered by a task and every covered AC exists;
#     progress.md lists every task.
set -uo pipefail
set -f
. "$(dirname "$0")/lib.sh"
cd "$(git rev-parse --show-toplevel 2>/dev/null)" 2>/dev/null || fw_die "not inside a git repository"
fw_load_config || fw_die "feature workflow is not installed in this repo (no .feature-workflow/config.env). Run the feature-workflow setup skill."

id=${1:?usage: lint-spec.sh <feature-id> [git-ref]}
ref=${2:-}
dir="$FW_FEATURES_DIR/$id"
errors=0
err() { echo "  - $*" >&2; errors=$((errors + 1)); }

spec=$(fw_read "$ref" "$dir/feature-spec.md") || { echo "lint: $dir/feature-spec.md not found${ref:+ on $ref}" >&2; exit 1; }

fm_id=$(printf '%s\n' "$spec" | fw_fm_field id)
status=$(printf '%s\n' "$spec" | fw_fm_field status)
[ "$fm_id" = "$id" ] || err "frontmatter id '$fm_id' must equal the folder name '$id'"
case "$status" in draft|ready|done) ;; *) err "status '$status' must be draft, ready or done" ;; esac
# With a plan, every feature that is not done comes from it.
if [ "$status" != done ] && fw_read "$ref" "$FW_PLAN_PATH" >/dev/null && ! fw_plan_ids "$ref" | grep -qx "$id"; then
  err "$id is not in $FW_PLAN_PATH; add it to the plan first"
fi
if [ "$status" = ready ] && fw_read "$ref" "$FW_PLAN_PATH" >/dev/null \
   && [ "$(fw_read "$ref" "$FW_PLAN_PATH" | fw_fm_field status)" != ready ]; then
  err "$FW_PLAN_PATH is not ready; a feature spec is approved only against a ready plan"
fi
# A spec is approved only once the contracts it uses are fixed: every plan dependency has a ready spec or is done.
if [ "$status" = ready ] && fw_read "$ref" "$FW_PLAN_PATH" >/dev/null; then
  for d in $(fw_feature_ids "$(fw_plan_field "$id" "Depends on" "$ref")"); do
    fw_feature_done "$d" "$ref" || [ "$(fw_spec_status "$d" "$ref")" = ready ] \
      || err "plan dependency $d has no ready spec yet; its contracts must be fixed before this spec is ready"
  done
fi

if [ "$status" = ready ] || [ "$status" = done ]; then
  for f in owner approved_at; do
    v=$(printf '%s\n' "$spec" | fw_fm_field "$f")
    fw_is_placeholder "$v" && err "frontmatter '$f' is empty or a placeholder"
  done
  printf '%s\n' "$spec" | fw_fm_field approved_at | grep -qE '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' \
    || err "approved_at must be YYYY-MM-DD"

  acs=$(printf '%s\n' "$spec" | fw_spec_acs)
  [ -n "$acs" ] || err "feature-spec.md has no acceptance criteria rows (| AC-NN | ... |)"

  scen=$(fw_read "$ref" "$dir/acceptance/scenarios.md") || err "acceptance/scenarios.md is missing"
  for ac in $acs; do
    block=$(printf '%s\n' "$scen" | awk -v h="## $ac" '$0 == h { on = 1; next } /^## / { on = 0 } on')
    if ! printf '%s\n' "$scen" | grep -qx "## $ac"; then
      err "$ac has no '## $ac' section in acceptance/scenarios.md"; continue
    fi
    tf=$(printf '%s\n' "$block" | sed -n 's/^- \*\*Test file:\*\*[[:space:]]*//p' | head -1)
    fw_is_placeholder "$tf" && err "$ac scenario has no Test file"
    # Only the scenario's Type and the AC row's last cell (Verification) say how it is verified;
    # the criterion text may mention e2e (e.g. "`npm run test:e2e` exits 0") without being one.
    if { printf '%s\n' "$block" | sed -n 's/^- \*\*Type:\*\*//p'
         printf '%s\n' "$spec" | grep -E "^\|[[:space:]]*$ac[[:space:]]*\|" | sed -E 's/[[:space:]|]*$//; s/.*\|//'; } \
         | grep -iE '(^|[^[:alnum:]])e2e([^[:alnum:]]|$)' >/dev/null \
      && ! fw_read "$ref" .claude/skills/verify/SKILL.md >/dev/null; then
      err "$ac is an e2e scenario but the project has no .claude/skills/verify/SKILL.md (how to start, drive and stop the app)"
    fi
  done

  tasks=$(fw_read "$ref" "$dir/tasks.md") || err "tasks.md is missing"
  fields=$(printf '%s\n' "$tasks" | fw_task_fields)
  ids=$(printf '%s\n' "$tasks" | sed -nE 's/^## (T-[0-9]+).*/\1/p')
  [ -n "$ids" ] || err "tasks.md has no tasks (## T-NN: ...)"
  covered=""; seen=""
  for t in $ids; do
    d=$(printf '%s\n' "$fields" | awk -F'\t' -v t="$t" '$1 == t && $2 == "Depends on" { print $3 }')
    for dep in $(printf '%s\n' "$d" | grep -oE 'T-[0-9]+' || true); do
      case " $seen " in *" $dep "*) ;; *) err "$t depends on $dep, which is not a task listed before it" ;; esac
    done
    seen="$seen $t"
    v=$(printf '%s\n' "$fields" | awk -F'\t' -v t="$t" '$1 == t && $2 == "Verify" { print $3 }')
    fw_is_placeholder "$v" && err "$t has no Verify command"
    c=$(printf '%s\n' "$fields" | awk -F'\t' -v t="$t" '$1 == t && $2 == "Covers AC" { print $3 }')
    [ -n "$c" ] || err "$t has no 'Covers AC' line (use — if none)"
    for ac in $(printf '%s\n' "$c" | grep -oE 'AC-[0-9]+'); do
      printf '%s\n' "$acs" | grep -qx "$ac" || err "$t covers $ac, which is not in feature-spec.md"
      covered="$covered $ac"
    done
  done
  for ac in $acs; do
    case " $covered " in *" $ac "*) ;; *) err "$ac is not covered by any task" ;; esac
  done

  progress=$(fw_read "$ref" "$dir/progress.md") || err "progress.md is missing"
  for t in $ids; do
    printf '%s\n' "$progress" | grep -qE "^## $t(:|[[:space:]]|$)" || err "progress.md has no '## $t' entry"
  done
fi

if [ "$errors" -gt 0 ]; then
  echo "lint: $id has $errors problem(s)" >&2; exit 1
fi
echo "lint: $id OK ($status)"
