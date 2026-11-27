#!/usr/bin/env bash
# Shows each planned feature's state and next step, computed from BASE (never stored in the plan).
# Usage: plan-status.sh
#   done            report merged on BASE, or spec status: done
#   implement       spec ready on BASE and every dependency done
#   wait: <ids>     spec ready, dependencies not done yet
#   spec in review  spec draft on BASE, or an open spec/<id> branch
#   write spec      no spec yet; every dependency is done or has a ready spec (its contracts are fixed)
#   wait spec: <ids> no spec yet; these dependencies have no ready spec
set -uo pipefail
. "$(dirname "$0")/../../../scripts/lib.sh"
cd "$(git rev-parse --show-toplevel 2>/dev/null)" 2>/dev/null || fw_die "not inside a git repository"
fw_load_config || fw_die "feature workflow is not installed in this repo (no .feature-workflow/config.env). Run the feature-workflow setup skill."
GIT_TERMINAL_PROMPT=0 git fetch -q "$FW_REMOTE" 2>/dev/null || echo "warning: git fetch failed; using local refs" >&2

fw_read "$BASE" "$FW_PLAN_PATH" >/dev/null || fw_die "no $FW_PLAN_PATH on $BASE. Write the plan first (plan skill)."
ps=$(fw_read "$BASE" "$FW_PLAN_PATH" | fw_fm_field status)
echo "plan: $ps on $BASE"
[ "$ps" = ready ] || echo "the plan is not ready: finish it on ${FW_SPEC_PREFIX}plan before writing feature specs"

branches=$(git for-each-ref --format='%(refname)' refs/heads refs/remotes)
for id in $(fw_plan_ids "$BASE"); do
  deps=$(fw_feature_ids "$(fw_plan_field "$id" "Depends on" "$BASE")")
  st=$(fw_spec_status "$id" "$BASE")
  if fw_feature_done "$id" "$BASE"; then state=done
  elif [ "$st" = ready ]; then
    open=$(fw_plan_open_deps "$id" "$BASE" | tr '\n' ' ')
    if [ -z "$open" ]; then state=implement; else state="wait: ${open% }"; fi
  elif [ -n "$st" ] || printf '%s\n' "$branches" | grep -qE "/$(fw_re_escape "$FW_SPEC_PREFIX$id")\$"; then state="spec in review"
  else
    missing=""
    for d in $deps; do
      fw_feature_done "$d" "$BASE" || [ "$(fw_spec_status "$d" "$BASE")" = ready ] || missing="$missing $d"
    done
    if [ -z "$missing" ]; then state="write spec"; else state="wait spec:$missing"; fi
  fi
  printf '%-32s %s\n' "$id" "$state"
done
