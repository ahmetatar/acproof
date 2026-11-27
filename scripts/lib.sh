# Shared helpers for the feature workflow scripts. Sourced, never executed.
# Requires only bash (3.2+), git, sed, awk, grep, tr.

FW_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)
FW_HOME=$(cd "$FW_DIR/.." && pwd -P)   # the plugin root, or .feature-workflow/ in a project

fw_die() { echo "$*" >&2; exit 1; }

# --- configuration ---------------------------------------------------------

# Loads the project's config. Returns 1 when the project has not installed the workflow.
# Lookup: $FW_CONFIG, then config.env next to these scripts (the copy vendored into
# .feature-workflow/bin/, which CI runs from the base branch), then <repo>/.feature-workflow/config.env.
fw_load_config() {
  local file=${FW_CONFIG:-} line key val root
  if [ -z "$file" ]; then
    if [ -f "$FW_HOME/config.env" ]; then file="$FW_HOME/config.env"
    else
      root=$(git rev-parse --show-toplevel 2>/dev/null) || return 1
      file="$root/.feature-workflow/config.env"
    fi
  fi
  [ -f "$file" ] || return 1
  while IFS= read -r line || [ -n "$line" ]; do
    case "$line" in ''|'#'*) continue ;; esac
    key=${line%%=*}; val=${line#*=}
    case "$key" in ''|*[!A-Z0-9_]*) continue ;; esac
    case "$val" in
      \"*\") val=${val#\"}; val=${val%\"} ;;
      \'*\') val=${val#\'}; val=${val%\'} ;;
    esac
    # The environment wins over the file.
    if [ -z "${!key+x}" ]; then printf -v "$key" '%s' "$val"; fi
  done < "$file"
  : "${FW_REMOTE:=origin}" "${FW_BASE_BRANCH:=develop}" "${FW_FEATURES_DIR:=docs/features}"
  : "${FW_FEATURE_PREFIX:=feature/}" "${FW_SPEC_PREFIX:=spec/}" "${FW_WORKFLOW_PREFIX:=workflow/}"
  : "${FW_UNGATED_PREFIXES:=}" "${FW_WORKFLOW_PATHS:=.feature-workflow/}"
  : "${FW_TEST_PATH_REGEX:=(^|/)(test|tests|__tests__)/|[._-](test|spec)\.[A-Za-z0-9]+$}"
  : "${FW_TEST_DISABLE_REGEX:=\.(skip|only)\(}"
  : "${FW_TEST_ASSERT_REGEX:=expect\(|[Aa]ssert}"
  FW_FEATURES_DIR=${FW_FEATURES_DIR%/}
  BASE=${BASE:-$FW_REMOTE/$FW_BASE_BRANCH}

  FW_FD_RE=$(fw_re_escape "$FW_FEATURES_DIR")
  # The project's one intent and the plan derived from it. Both locked like a spec.
  FW_INTENT_PATH="$FW_FEATURES_DIR/INTENT.md"
  FW_PLAN_PATH="$FW_FEATURES_DIR/PLAN.md"
  # Locked files: written and approved in the spec phase (per feature) or the plan phase.
  FW_LOCKED_RE="^$FW_FD_RE/[^/]+/(feature-spec\.md|tasks\.md|acceptance/)|^$FW_FD_RE/(INTENT|PLAN)\.md\$"
  local p re=""
  for p in $FW_WORKFLOW_PATHS; do
    case "$p" in
      */) re="$re|^$(fw_re_escape "$p")" ;;
      *)  re="$re|^$(fw_re_escape "$p")\$" ;;
    esac
  done
  FW_WORKFLOW_RE=${re#|}
  [ -n "$FW_WORKFLOW_RE" ] || FW_WORKFLOW_RE='^$'
}

fw_re_escape() { printf '%s' "$1" | sed 's/[][\.*^$()+?{}|]/\\&/g'; }

# --- paths -----------------------------------------------------------------

fw_is_locked()   { printf '%s\n' "$1" | grep -qiE "$FW_LOCKED_RE"; }
fw_is_workflow() { printf '%s\n' "$1" | grep -qiE "$FW_WORKFLOW_RE"; }
fw_in_features() { printf '%s\n' "$1" | grep -qiE "^$FW_FD_RE/"; }

fw_lower() { printf '%s' "$1" | tr '[:upper:]' '[:lower:]'; }

# What a spec branch may change. spec/plan: only INTENT.md and PLAN.md (one plan file; its history
# is git, so no drafts or revisions next to it). spec/<id>: only feature folders (feature-NN-slug/).
fw_is_plan_file() {
  case "$(fw_lower "$1")" in "$(fw_lower "$FW_PLAN_PATH")"|"$(fw_lower "$FW_INTENT_PATH")") return 0 ;; esac
  return 1
}
fw_spec_may_change() { # fw_spec_may_change <branch> <path>
  if [ "$1" = "${FW_SPEC_PREFIX}plan" ]; then fw_is_plan_file "$2"; return; fi
  printf '%s\n' "$2" | grep -qiE "^$FW_FD_RE/feature-[0-9]+-[^/]+/"
}
fw_spec_scope_msg() { # fw_spec_scope_msg <branch>
  if [ "$1" = "${FW_SPEC_PREFIX}plan" ]; then
    echo "a ${FW_SPEC_PREFIX}plan branch may change only $FW_INTENT_PATH and $FW_PLAN_PATH (one plan file; its history is git)"
  else
    echo "a ${FW_SPEC_PREFIX}<id> branch may change only feature folders ($FW_FEATURES_DIR/feature-NN-slug/); $FW_INTENT_PATH and $FW_PLAN_PATH change on ${FW_SPEC_PREFIX}plan, code on $FW_FEATURE_PREFIX<id>"
  fi
}

# Resolve a path the way the filesystem will: absolute, every existing component's symlink
# followed, and ".." applied to the physical directory (so "link/.." goes where the kernel goes).
fw_resolve() {
  local p=$1 base=${2:-$PWD} cur=/ part next target n=0 i j
  local -a parts tparts
  case "$p" in /*) ;; *) p="$base/$p" ;; esac
  IFS=/ read -r -a parts <<< "$p"
  i=0
  while [ "$i" -lt "${#parts[@]}" ]; do
    part=${parts[$i]}; i=$((i + 1))
    case "$part" in
      ''|.) continue ;;
      ..) cur=$(dirname "$cur"); continue ;;
    esac
    next="${cur%/}/$part"
    if [ -L "$next" ] && [ "$n" -lt 40 ]; then
      # Replace the link with its target, keep the remaining parts, start over from cur.
      n=$((n + 1)); target=$(readlink "$next")
      case "$target" in /*) cur=/ ;; esac
      IFS=/ read -r -a tparts <<< "$target"
      j=$i
      while [ "$j" -lt "${#parts[@]}" ]; do tparts[${#tparts[@]}]=${parts[$j]}; j=$((j + 1)); done
      parts=(); j=0
      while [ "$j" -lt "${#tparts[@]}" ]; do parts[$j]=${tparts[$j]}; j=$((j + 1)); done
      i=0; continue
    fi
    if [ -d "$next" ]; then cur=$(CDPATH='' cd "$next" && pwd -P); else cur=$next; fi
  done
  printf '%s' "$cur"
}

# Deepest existing directory of a path (to ask git which repo it belongs to).
fw_existing_dir() {
  local d=$1
  [ -d "$d" ] || d=$(dirname "$d")
  while [ ! -d "$d" ]; do d=$(dirname "$d"); done
  printf '%s' "$d"
}

# --- git -------------------------------------------------------------------

# Current branch, also during a rebase (where HEAD is detached).
fw_current_branch() {
  local b gd f
  b=$(git branch --show-current 2>/dev/null)
  if [ -z "$b" ]; then
    gd=$(git rev-parse --git-dir 2>/dev/null)
    for f in "$gd/rebase-merge/head-name" "$gd/rebase-apply/head-name"; do
      [ -f "$f" ] && { b=$(sed 's#^refs/heads/##' "$f"); break; }
    done
  fi
  printf '%s' "$b"
}

# Prints: feature | spec | workflow | ungated | base | unknown
fw_branch_kind() {
  local b=${1#refs/heads/} p
  case "$b" in
    "$FW_FEATURE_PREFIX"?*)  echo feature; return ;;
    "$FW_SPEC_PREFIX"?*)     echo spec; return ;;
    "$FW_WORKFLOW_PREFIX"?*) echo workflow; return ;;
    "$FW_BASE_BRANCH")       echo base; return ;;
  esac
  for p in $FW_UNGATED_PREFIXES; do
    case "$b" in "$p"?*) echo ungated; return ;; esac
  done
  echo unknown
}

fw_allowed_prefixes() { echo "$FW_FEATURE_PREFIX<id> $FW_SPEC_PREFIX<id> $FW_WORKFLOW_PREFIX<name> $FW_UNGATED_PREFIXES"; }

# Read a file from a ref, or from the working tree when ref is empty.
fw_read() {
  local ref=$1 path=$2
  if [ -z "$ref" ]; then cat "$path" 2>/dev/null; else git show "$ref:$path" 2>/dev/null; fi
}

# --- spec documents --------------------------------------------------------

# Frontmatter field value (comment and surrounding spaces stripped). stdin: document.
fw_fm_field() {
  awk -v f="$1" '
    NR == 1 { if ($0 != "---") exit; next }
    $0 == "---" { exit }
    index($0, f ":") == 1 {
      v = substr($0, length(f) + 2)
      sub(/[ \t]+#.*$/, "", v); sub(/^[ \t]+/, "", v); sub(/[ \t]+$/, "", v)
      print v; exit
    }'
}

fw_spec_path() { printf '%s/%s/feature-spec.md' "$FW_FEATURES_DIR" "$1"; }

# Spec status on a ref ("" if the spec does not exist there).
fw_spec_status() { fw_read "$2" "$(fw_spec_path "$1")" | fw_fm_field status; }

# Field lines of "## <PREFIX>-NN" sections. stdin: document.
# Prints "<section id><TAB><field><TAB><value>" for every "- **Field:** value" line under "## <PREFIX>-NN".
fw_section_fields() {
  awk -v re="^## $1-[0-9]+" '
    $0 ~ re { split($2, a, ":"); task = a[1]; next }
    /^## / { task = ""; next }
    task != "" && /^- \*\*[^*]+:\*\*/ {
      line = $0; sub(/^- \*\*/, "", line)
      i = index(line, ":**"); f = substr(line, 1, i - 1); v = substr(line, i + 3)
      sub(/^[ \t]+/, "", v); sub(/[ \t]+$/, "", v)
      print task "\t" f "\t" v
    }'
}

# Task blocks of tasks.md / progress.md ("## T-NN").
fw_task_fields() { fw_section_fields T; }

# AC ids in the acceptance criteria table of a spec. stdin: feature-spec.md.
fw_spec_acs() { sed -nE 's/^\|[[:space:]]*(AC-[0-9]+)[[:space:]]*\|.*/\1/p' | sort -u; }

# Path of a feature's verification report.
fw_report_path() { printf '%s/%s/evidence/report.md' "$FW_FEATURES_DIR" "$1"; }

# --- plan ------------------------------------------------------------------

# Feature entries of PLAN.md ("## feature-NN-slug: title"), in plan order, on a ref.
fw_plan_ids() { fw_read "$1" "$FW_PLAN_PATH" | sed -nE 's/^## (feature-[0-9]+-[a-z0-9-]+)(:.*)?$/\1/p'; }

# Field of one plan entry: fw_plan_field <id> <field> <ref>
fw_plan_field() {
  fw_read "$3" "$FW_PLAN_PATH" | fw_section_fields feature | awk -F'\t' -v i="$1" -v f="$2" '$1 == i && $2 == f { print $3; exit }'
}

# Feature ids in a value (e.g. a Depends on line).
fw_feature_ids() { printf '%s\n' "$1" | grep -oE 'feature-[0-9]+-[a-z0-9]+(-[a-z0-9]+)*' || true; }

# A feature is done on a ref when its spec says done or its verification report was merged there.
fw_feature_done() {
  [ "$(fw_spec_status "$1" "$2")" = done ] && return 0
  fw_read "$2" "$(fw_report_path "$1")" >/dev/null
}

# Plan dependencies of <id> that are not done on <ref>. Prints one id per line.
fw_plan_open_deps() {
  local d
  for d in $(fw_feature_ids "$(fw_plan_field "$1" "Depends on" "$2")"); do
    fw_feature_done "$d" "$2" || echo "$d"
  done
}

# A field value that is still a template placeholder or empty: "", "—", "-", "...", or a value
# that starts with a <...> template token (backticks ignored). "p95 < 200ms" or "Map<K,V>" is real.
fw_is_placeholder() {
  local v
  v=$(printf '%s' "$1" | tr -d '`' | sed 's/^[[:space:]]*//')
  case "$v" in ''|'—'|'-'|'...'|'<'*'>'*) return 0 ;; esac
  return 1
}

# Filled fields of the "## Handover" section of a progress.md. stdin: progress.md.
# Prints "<field><TAB><value>" for every field that is not a placeholder.
fw_handover_open() {
  local f v
  awk '/^## / { on = ($0 == "## Handover"); next }
       on && /^- \*\*[^*]+:\*\*/ {
         line = $0; sub(/^- \*\*/, "", line)
         i = index(line, ":**"); print substr(line, 1, i - 1) "\t" substr(line, i + 3)
       }' | while IFS=$'\t' read -r f v; do
    fw_is_placeholder "$v" || printf '%s\t%s\n' "$f" "$v"
  done
}

# A full commit id (SHA-1 or SHA-256), not a ref name like HEAD that always resolves to the tip.
fw_is_sha() { printf '%s' "$1" | grep -qxE '[0-9a-f]{40}|[0-9a-f]{64}'; }
