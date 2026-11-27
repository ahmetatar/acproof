#!/usr/bin/env bash
# PR guard. CI runs this script from a trusted copy of the base branch, never the PR's copy.
# Env: BASE (default <remote>/<base branch>), HEAD_REF (default HEAD), SOURCE_BRANCH (default current branch)
#
# Rules by source branch:
#   any        : locked files (feature-spec.md, tasks.md, acceptance/, INTENT.md, PLAN.md) change only in spec PRs;
#                workflow files change only in workflow PRs; branch name must follow the workflow.
#   spec/plan  : only INTENT.md and PLAN.md may change, and they must lint.
#   spec/<id>  : only feature folders in FEATURES_DIR may change; changed features must lint; no feature number reuse.
#   workflow/* : only workflow files may change.
#   feature/*  : only its own folder in FEATURES_DIR; spec must be 'ready' on BASE; with a PLAN.md on BASE,
#                the feature is in it and its plan dependencies are done on BASE; Handover empty;
#                verified tasks need evidence and verified dependencies; every task verified;
#                evidence/report.md passes every AC for a full commit SHA with no later code change.
#   feature/*, ungated : tests may not be deleted, disabled or lose assertions (unless the spec allows).
set -uo pipefail
set -f   # globs in config and spec values (allow_test_changes) are patterns, never filesystem matches
. "$(dirname "$0")/lib.sh"
cd "$(git rev-parse --show-toplevel 2>/dev/null)" 2>/dev/null || fw_die "not inside a git repository"
fw_load_config || fw_die "feature workflow is not installed in this repo (no .feature-workflow/config.env). Run the feature-workflow setup skill."

HEAD_REF=${HEAD_REF:-HEAD}
SOURCE_BRANCH=${SOURCE_BRANCH:-$(fw_current_branch)}
SOURCE_BRANCH=${SOURCE_BRANCH#refs/heads/}
kind=$(fw_branch_kind "$SOURCE_BRANCH")
failures=0
fail() { echo "FAIL: $*" >&2; failures=$((failures + 1)); }

git rev-parse -q --verify "$BASE^{commit}" >/dev/null || fw_die "FAIL: base ref $BASE not found (fetch it first)."
git rev-parse -q --verify "$HEAD_REF^{commit}" >/dev/null || fw_die "FAIL: head ref $HEAD_REF not found."

# Paths are compared raw (quotePath off). Git still quotes paths with control characters, quotes or
# backslashes; those cannot be matched reliably, so the guard refuses them.
gitq() { git -c core.quotePath=false "$@"; }
# --no-renames: a rename shows as delete + add, so moving a locked file is caught.
status_lines=$(gitq diff --no-renames --name-status "$BASE...$HEAD_REF") || fw_die "FAIL: git diff $BASE...$HEAD_REF failed."
changed=$(printf '%s\n' "$status_lines" | cut -f2- | grep -v '^$' || true)
quoted=$(printf '%s\n' "$changed" | grep '^"' || true)
[ -z "$quoted" ] || { echo "FAIL: paths with quotes, backslashes or control characters are not supported:" >&2
                      printf '%s\n' "$quoted" | sed 's/^/    /' >&2; exit 1; }

list_fail() { # list_fail <message> <paths>
  [ -n "$2" ] || return 0
  fail "$1"; printf '%s\n' "$2" | sed 's/^/    /' >&2
}

each_changed() { # each_changed <predicate> [negate]
  local p
  while IFS= read -r p; do
    [ -n "$p" ] || continue
    if [ "${2:-}" = not ]; then "$1" "$p" || echo "$p"; else "$1" "$p" && echo "$p"; fi
  done <<< "$changed"
}

case "$kind" in
  base|unknown)
    fail "branch '$SOURCE_BRANCH' does not follow the workflow. Allowed: $(fw_allowed_prefixes)" ;;
esac

[ "$kind" = spec ]     || list_fail "locked files change only in a $FW_SPEC_PREFIX<id> PR:" "$(each_changed fw_is_locked)"
[ "$kind" = workflow ] || list_fail "workflow files change only in a $FW_WORKFLOW_PREFIX<name> PR:" "$(each_changed fw_is_workflow)"

# --- spec PR -----------------------------------------------------------------
if [ "$kind" = spec ]; then
  spec_ok() { fw_spec_may_change "$SOURCE_BRANCH" "$1"; }
  list_fail "$(fw_spec_scope_msg "$SOURCE_BRANCH"):" "$(each_changed spec_ok not)"

  if printf '%s\n' "$changed" | grep -qixE "$(fw_re_escape "$FW_PLAN_PATH")|$(fw_re_escape "$FW_INTENT_PATH")"; then
    bash "$FW_DIR/lint-plan.sh" "$HEAD_REF" || fail "PLAN.md does not lint (see above)"
  fi
  features=$(printf '%s\n' "$changed" | sed -nE "s#^$FW_FD_RE/([^/]+)/.*#\1#p" | sort -u)
  base_dirs=$(gitq ls-tree --name-only "$BASE:$FW_FEATURES_DIR" 2>/dev/null || true)
  for f in $features; do
    if fw_read "$HEAD_REF" "$(fw_spec_path "$f")" >/dev/null; then
      bash "$FW_DIR/lint-spec.sh" "$f" "$HEAD_REF" || fail "$f does not lint (see above)"
    fi
    num=$(printf '%s' "$f" | sed -nE 's/^feature-([0-9]+)-.*/\1/p')
    if [ -n "$num" ] && ! printf '%s\n' "$base_dirs" | grep -qx "$f"; then
      clash=$(printf '%s\n' "$base_dirs" | grep -E "^feature-0*$((10#$num))-" || true)
      [ -n "$clash" ] && fail "feature number $num is already used on $BASE by: $clash (renumber with new-feature.sh)"
    fi
  done
fi

# --- workflow PR ---------------------------------------------------------------
if [ "$kind" = workflow ]; then
  list_fail "a workflow PR may only change workflow files ($FW_WORKFLOW_PATHS):" "$(each_changed fw_is_workflow not)"
fi

# --- feature PR ------------------------------------------------------------------
allow_globs=""
if [ "$kind" = feature ]; then
  id=${SOURCE_BRANCH#"$FW_FEATURE_PREFIX"}
  id_re=$(fw_re_escape "$id")
  list_fail "a feature PR may change only its own folder $FW_FEATURES_DIR/$id/ in $FW_FEATURES_DIR/:" \
    "$(printf '%s\n' "$changed" | grep -iE "^$FW_FD_RE/" | grep -viE "^$FW_FD_RE/$id_re/" || true)"
  list_fail "progress.md has an open Handover; answer it and reset it to — before the PR:" \
    "$(fw_read "$HEAD_REF" "$FW_FEATURES_DIR/$id/progress.md" | fw_handover_open)"
  st=$(fw_spec_status "$id" "$BASE")
  [ "$st" = ready ] || fail "spec $(fw_spec_path "$id") must be 'ready' on $BASE (status: '${st:-missing}')"
  allow_globs=$(fw_read "$BASE" "$(fw_spec_path "$id")" | fw_fm_field allow_test_changes)
  if fw_read "$BASE" "$FW_PLAN_PATH" >/dev/null; then
    if ! fw_plan_ids "$BASE" | grep -qx "$id"; then
      fail "$id is not in $FW_PLAN_PATH on $BASE; add it through a ${FW_SPEC_PREFIX}plan PR first"
    else
      list_fail "$id depends on features that are not done on $BASE (merged with their report, or status: done):" \
        "$(fw_plan_open_deps "$id" "$BASE")"
    fi
  fi

  tasks=$(fw_read "$BASE" "$FW_FEATURES_DIR/$id/tasks.md" | fw_task_fields)
  progress=$(fw_read "$HEAD_REF" "$FW_FEATURES_DIR/$id/progress.md" | fw_task_fields)
  for t in $(printf '%s\n' "$progress" | awk -F'\t' '$2 == "Status" && $3 == "verified" { print $1 }'); do
    ev=$(printf '%s\n' "$progress" | awk -F'\t' -v t="$t" '$1 == t && $2 == "Evidence" { print $3 }')
    fw_is_placeholder "$ev" && fail "$t is 'verified' in progress.md but has no Evidence"
    deps=$(printf '%s\n' "$tasks" | awk -F'\t' -v t="$t" '$1 == t && $2 == "Depends on" { print $3 }' | grep -oE 'T-[0-9]+' || true)
    for d in $deps; do
      ds=$(printf '%s\n' "$progress" | awk -F'\t' -v t="$d" '$1 == t && $2 == "Status" { print $3 }')
      [ "$ds" = verified ] || fail "$t is 'verified' but its dependency $d is '${ds:-missing}'"
    done
  done

  # Feature verification: every task verified, and a passing report for a commit of this
  # branch with no code change after it (only progress.md and evidence/ may follow).
  for t in $(fw_read "$BASE" "$FW_FEATURES_DIR/$id/tasks.md" | sed -nE 's/^## (T-[0-9]+).*/\1/p'); do
    s=$(printf '%s\n' "$progress" | awk -F'\t' -v t="$t" '$1 == t && $2 == "Status" { print $3 }')
    [ "$s" = verified ] || fail "$t is '${s:-missing}'; a feature PR needs every task verified"
  done
  rp=$(fw_report_path "$id")
  if ! report=$(fw_read "$HEAD_REF" "$rp"); then
    fail "no verification report $rp (run the feature-workflow verify skill)"
  else
    vc=$(printf '%s\n' "$report" | fw_fm_field commit)
    if ! fw_is_sha "$vc"; then
      fail "report commit '$vc' must be the full commit SHA (git rev-parse HEAD), not a ref name"
    elif ! git rev-parse -q --verify "$vc^{commit}" >/dev/null || ! git merge-base --is-ancestor "$vc" "$HEAD_REF"; then
      fail "report commit '$vc' is not in this branch's history (rebased or amended?); verify again"
    else
      list_fail "code changed after the verified commit $vc; verify again:" \
        "$(gitq diff --no-renames --name-only "$vc" "$HEAD_REF" | grep -vE "^$FW_FD_RE/$id_re/(progress\.md|evidence/)" || true)"
    fi
    rf=$(printf '%s\n' "$report" | fw_section_fields AC)
    for ac in $(fw_read "$BASE" "$(fw_spec_path "$id")" | fw_spec_acs); do
      rget() { printf '%s\n' "$rf" | awk -F'\t' -v a="$ac" -v f="$1" '$1 == a && $2 == f { print $3; exit }'; }
      r=$(rget Result); e=$(rget Evidence); g=$(rget Auditor)
      [ "$r" = pass ] || fail "$ac result in the report is '${r:-missing}' (must be pass)"
      fw_is_placeholder "$e" && fail "$ac has no Evidence in the report"
      case "$(fw_lower "$g")" in pass|pass[!a-z]*) ;; *) fail "$ac auditor verdict is '${g:-missing}' (must start with pass)" ;; esac
    done
  fi
fi

# --- test guard (feature and ungated PRs) ---------------------------------------
allowed() {
  local g
  for g in $allow_globs; do
    # shellcheck disable=SC2254
    case "$1" in $g) return 0 ;; esac
  done
  return 1
}

if [ "$kind" = feature ] || [ "$kind" = ungated ]; then
  while IFS=$'\t' read -r st path; do
    [ -n "${path:-}" ] || continue
    printf '%s\n' "$path" | grep -qE "$FW_TEST_PATH_REGEX" || continue
    allowed "$path" && continue
    case "$st" in
      D) fail "test file deleted: $path" ; continue ;;
    esac
    diff=$(git diff --no-renames -U0 "$BASE...$HEAD_REF" -- ":(literal)$path")
    added=$(printf '%s\n' "$diff" | grep -E '^\+' | grep -vE '^\+\+\+ ' || true)
    removed=$(printf '%s\n' "$diff" | grep -E '^-' | grep -vE '^--- ' || true)
    if printf '%s\n' "$added" | grep -qE "$FW_TEST_DISABLE_REGEX"; then
      fail "test disabled or focused (skip/only/xit/...) in $path"
    fi
    if [ "$st" = M ]; then
      a=$(printf '%s\n' "$added" | grep -cE "$FW_TEST_ASSERT_REGEX" || true)
      r=$(printf '%s\n' "$removed" | grep -cE "$FW_TEST_ASSERT_REGEX" || true)
      [ "$r" -gt "$a" ] && fail "existing test lost assertions in $path ($r removed, $a added)"
    fi
  done <<< "$status_lines"
fi

if [ "$failures" -gt 0 ]; then
  echo "PR guard: $failures failure(s) for $SOURCE_BRANCH ($kind)" >&2; exit 1
fi
echo "OK: PR guard passed ($SOURCE_BRANCH, $kind)"
