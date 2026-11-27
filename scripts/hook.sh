#!/usr/bin/env bash
# Claude Code PreToolUse hook (Edit | Write | MultiEdit | NotebookEdit | Bash).
# Exit 2 blocks the tool call; the stderr message goes to Claude.
# This is a local brake. The enforcing check is guard-pr.sh in CI.
set -uo pipefail
set -f
. "$(dirname "$0")/lib.sh"

block() { echo "BLOCKED: $*" >&2; exit 2; }

input=$(cat)

have_jq() { [ -z "${FW_NO_JQ:-}" ] && command -v jq >/dev/null 2>&1; }

json_get() { # json_get <key> : first string value of key in the hook input
  if have_jq >/dev/null 2>&1; then
    printf '%s' "$input" | jq -r --arg k "$1" '(.tool_input[$k] // .[$k] // empty) | strings' 2>/dev/null | head -1
  else
    printf '%s' "$input" | sed -n "s/.*\"$1\"[[:space:]]*:[[:space:]]*\"\([^\"]*\)\".*/\1/p" | head -1
  fi
}

tool=$(json_get tool_name)
cwd=$(json_get cwd); [ -n "$cwd" ] && [ -d "$cwd" ] || cwd=$PWD

# Is the spec of <id> ready on BASE? Fetches once if the local ref looks stale.
spec_ready() {
  [ "$(fw_spec_status "$1" "$BASE")" = ready ] && return 0
  GIT_TERMINAL_PROMPT=0 git fetch -q "$FW_REMOTE" "+refs/heads/$FW_BASE_BRANCH:refs/remotes/$FW_REMOTE/$FW_BASE_BRANCH" 2>/dev/null
  [ "$(fw_spec_status "$1" "$BASE")" = ready ]
}

check_edit() {
  local path=$1 abs dir root rel branch kind id open
  abs=$(fw_resolve "$path" "$cwd")
  dir=$(fw_existing_dir "$abs")
  root=$(git -C "$dir" rev-parse --show-toplevel 2>/dev/null) || exit 0   # not in a git repo
  root=$(cd "$root" && pwd -P)
  case "$(fw_lower "$abs")/" in
    "$(fw_lower "$root")"/*) rel=${abs:${#root}+1} ;;
    *) exit 0 ;;
  esac
  cd "$root" || exit 0
  fw_load_config || exit 0   # this repo does not use the workflow
  branch=$(fw_current_branch); kind=$(fw_branch_kind "$branch")

  if [ "$kind" != spec ] && fw_is_locked "$rel"; then
    block "$rel is locked (spec, acceptance, tasks). Only a $FW_SPEC_PREFIX<id> branch may change it. Stop and write the needed change in the Handover section of progress.md."
  fi
  if [ "$kind" != workflow ] && fw_is_workflow "$rel"; then
    block "$rel is a workflow file. Only a $FW_WORKFLOW_PREFIX<name> branch may change it. Ask a human."
  fi
  case "$kind" in
    spec)
      fw_in_features "$rel" || block "a spec branch may only change $FW_FEATURES_DIR/. Code belongs on $FW_FEATURE_PREFIX<id>." ;;
    workflow)
      fw_is_workflow "$rel" || block "a workflow branch may only change workflow files ($FW_WORKFLOW_PATHS)." ;;
    feature)
      id=${branch#"$FW_FEATURE_PREFIX"}
      spec_ready "$id" || block "spec $(fw_spec_path "$id") is not 'ready' on $BASE (status: '$(fw_spec_status "$id" "$BASE")'). Write and merge the spec on $FW_SPEC_PREFIX$id first."
      if fw_read "$BASE" "$FW_PLAN_PATH" >/dev/null; then
        fw_plan_ids "$BASE" | grep -qx "$id" || block "$id is not in $FW_PLAN_PATH on $BASE. Add it to the plan through a ${FW_SPEC_PREFIX}plan PR first."
        open=$(fw_plan_open_deps "$id" "$BASE" | tr '\n' ' ')
        if [ -n "$open" ]; then
          GIT_TERMINAL_PROMPT=0 git fetch -q "$FW_REMOTE" "+refs/heads/$FW_BASE_BRANCH:refs/remotes/$FW_REMOTE/$FW_BASE_BRANCH" 2>/dev/null
          open=$(fw_plan_open_deps "$id" "$BASE" | tr '\n' ' ')
        fi
        [ -z "$open" ] || block "$id depends on features that are not done on $BASE: ${open% }. Build them first (plan order in $FW_PLAN_PATH)."
      fi
      if fw_in_features "$rel" && ! printf '%s\n' "$rel" | grep -qiE "^$FW_FD_RE/$(fw_re_escape "$id")/"; then
        block "a feature branch may change only its own folder $FW_FEATURES_DIR/$id/ in $FW_FEATURES_DIR/."
      fi ;;
    ungated) ;;
    base) block "do not edit on $FW_BASE_BRANCH. Create a branch: $(fw_allowed_prefixes)" ;;
    *) block "branch '${branch:-detached HEAD}' does not follow the workflow. Use one of: $(fw_allowed_prefixes)" ;;
  esac
}

# Bash: block commands that both name a protected file and can write.
check_bash() {
  local cmd tokens p hit=""
  # Without jq, scan the raw input: a sed-extracted command could be cut at an escaped quote.
  if have_jq; then cmd=$(json_get command); else cmd=$input; fi
  [ -n "$cmd" ] || cmd=$input
  root=$(git -C "$cwd" rev-parse --show-toplevel 2>/dev/null) || exit 0
  cd "$root" || exit 0
  fw_load_config || exit 0
  case "$(fw_branch_kind "$(fw_current_branch)")" in spec|workflow) exit 0 ;; esac

  tokens="feature-spec.md tasks.md acceptance/ PLAN.md INTENT.md"
  for p in $FW_WORKFLOW_PATHS; do tokens="$tokens $p $(basename "$p")"; done
  for p in $tokens; do
    case "$(fw_lower "$cmd")" in *"$(fw_lower "$p")"*) hit=$p; break ;; esac
  done
  [ -n "$hit" ] || exit 0

  local w='(^|[^[:alnum:]_.-])'
  local stripped
  stripped=$(printf '%s' "$cmd" | sed -E 's/[0-9]*>&[0-9]+//g; s#[0-9]*>>?[[:space:]]*/dev/null##g')
  if printf '%s' "$stripped" | grep -qE ">|${w}(tee|rm|mv|cp|ln|install|truncate|dd|touch|chmod|patch|python[0-9.]*|node|ruby|perl|ed|ex|vi|vim|nano)([^[:alnum:]_-]|$)|sed[[:space:]].*-i|git[[:space:]]+(rm|mv|checkout|restore|apply|am|reset|stash|cherry-pick|revert|update-index)"; then
    block "this command references '$hit' (a locked or workflow file) and can write to it. Locked files change only on their own branch; ask a human."
  fi
}

case "$tool" in
  Bash) check_bash ;;
  Edit|Write|MultiEdit|NotebookEdit)
    path=$(json_get file_path); [ -n "$path" ] || path=$(json_get notebook_path)
    [ -n "$path" ] || block "could not read the target path from the $tool input."
    check_edit "$path" ;;
esac
exit 0
