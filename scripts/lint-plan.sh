#!/usr/bin/env bash
# Checks the project's INTENT.md and PLAN.md.
# Usage: lint-plan.sh [git-ref]     (no ref: reads the working tree)
#   - always: INTENT.md has content; status is draft|ready; every "## feature-..." heading is
#     feature-NN-slug; numbers are unique and not used by another feature folder; every entry has
#     Scope and Depends on; Depends on names only earlier entries; every feature named in Uses is
#     in Depends on; every Intent coverage row names plan features or "out of scope: <reason>";
#     every feature is backed by at least one intent row or is the Stack's Foundation; a Foundation
#     feature is in the plan, comes first, has no dependency and every other feature has one.
#   - ready: owner and approved_at set; no open questions; '## Stack' has Gates and Foundation and
#     no field left empty or a placeholder.
set -uo pipefail
set -f
. "$(dirname "$0")/lib.sh"
cd "$(git rev-parse --show-toplevel 2>/dev/null)" 2>/dev/null || fw_die "not inside a git repository"
fw_load_config || fw_die "feature workflow is not installed in this repo (no .feature-workflow/config.env). Run the feature-workflow setup skill."

ref=${1:-}
errors=0
err() { echo "  - $*" >&2; errors=$((errors + 1)); }

intent=$(fw_read "$ref" "$FW_INTENT_PATH") || err "$FW_INTENT_PATH not found${ref:+ on $ref}"
body=$(printf '%s\n' "${intent:-}" | awk '/<!--/ { c = 1 } !c && !/^#/ && NF { print } /-->/ { c = 0 }')
if [ -z "$body" ] || fw_is_placeholder "$(printf '%s\n' "$body" | head -1)"; then
  err "$FW_INTENT_PATH has no intent text (the human's own words)"
fi

plan=$(fw_read "$ref" "$FW_PLAN_PATH") || { echo "lint: $FW_PLAN_PATH not found${ref:+ on $ref}" >&2; exit 1; }
status=$(printf '%s\n' "$plan" | fw_fm_field status)
case "$status" in draft|ready) ;; *) err "status '$status' must be draft or ready" ;; esac

# Section body: lines under "## <name>" up to the next "## ".
section() { printf '%s\n' "$plan" | awk -v h="## $1" '$0 == h { on = 1; next } /^## / { on = 0 } on'; }

printf '%s\n' "$plan" | grep -E '^## feature-' | grep -vE '^## feature-[0-9]+-[a-z0-9]+(-[a-z0-9]+)*(:.*)?$' \
  | while IFS= read -r h; do echo "  - heading '$h' must be '## feature-NN-slug: Title'" >&2; done
bad=$(printf '%s\n' "$plan" | grep -E '^## feature-' | grep -cvE '^## feature-[0-9]+-[a-z0-9]+(-[a-z0-9]+)*(:.*)?$' || true)
errors=$((errors + bad))

ids=$(fw_plan_ids "$ref")
[ -n "$ids" ] || err "PLAN.md has no features (## feature-NN-slug: Title)"
fields=$(printf '%s\n' "$plan" | fw_section_fields feature)
get() { printf '%s\n' "$fields" | awk -F'\t' -v i="$1" -v f="$2" '$1 == i && $2 == f { print $3; exit }'; }
has() { printf '%s\n' "$fields" | awk -F'\t' -v i="$1" -v f="$2" '$1 == i && $2 == f { found = 1 } END { exit !found }'; }

folders=$(if [ -z "$ref" ]; then ls -1 "$FW_FEATURES_DIR" 2>/dev/null; else git ls-tree --name-only "$ref:$FW_FEATURES_DIR" 2>/dev/null; fi | grep -E '^feature-[0-9]+-' || true)
seen=""; nums=""
for id in $ids; do
  n=$((10#$(printf '%s' "$id" | sed -E 's/^feature-([0-9]+)-.*/\1/')))
  case " $nums " in *" $n "*) err "$id: feature number $n is used twice in the plan" ;; esac
  nums="$nums $n"
  clash=$(printf '%s\n' "$folders" | grep -E "^feature-0*$n-" | grep -vx "$id" || true)
  [ -n "$clash" ] && err "$id: feature number $n is already used by the folder $clash"
  fw_is_placeholder "$(get "$id" Scope)" && err "$id has no Scope"
  has "$id" "Depends on" || err "$id has no 'Depends on' line (use — if none)"
  deps=$(fw_feature_ids "$(get "$id" "Depends on")")
  for d in $deps; do
    case " $seen " in *" $d "*) ;; *) err "$id depends on $d, which is not a feature listed before it" ;; esac
  done
  for u in $(fw_feature_ids "$(get "$id" Uses)"); do
    printf '%s\n' "$deps" | grep -qx "$u" || err "$id uses $u but does not list it in Depends on"
  done
  seen="$seen $id"
done

rows=$(section "Intent coverage" | grep -E '^\|' | grep -vE '^\|[[:space:]:|-]+\|?[[:space:]]*$' | sed 1d)
[ -n "$rows" ] || err "'## Intent coverage' has no rows (| intent, quoted | feature-NN-slug or out of scope: reason |)"
backed=""
while IFS= read -r row; do
  [ -n "$row" ] || continue
  cell=$(printf '%s\n' "$row" | awk -F'|' '{ print $3 }' | sed 's/^[[:space:]]*//; s/[[:space:]]*$//')
  q=$(printf '%s\n' "$row" | awk -F'|' '{ print $2 }' | sed 's/^[[:space:]]*//; s/[[:space:]]*$//')
  fw_is_placeholder "$q" && err "intent coverage row has no intent text: $row"
  refs=$(fw_feature_ids "$cell")
  if [ -z "$refs" ]; then
    case "$(fw_lower "$cell")" in
      "out of scope:"?*) ;;
      *) err "intent coverage row must name a plan feature or 'out of scope: <reason>': $row" ;;
    esac
  fi
  for r in $refs; do
    printf '%s\n' "$ids" | grep -qx "$r" || err "intent coverage names $r, which is not in the plan"
    backed="$backed $r"
  done
done <<< "$rows"
# Stack: how the app is built. Foundation names the feature that sets it up, or — when the code already exists.
stack=$(section Stack | sed -nE 's/^- \*\*([^*]+):\*\*[[:space:]]*(.*)$/\1\t\2/p')
sget() { printf '%s\n' "$stack" | awk -F'\t' -v f="$1" '$1 == f { print $2; exit }'; }
foundation=$(fw_feature_ids "$(sget Foundation)")
for fd in $foundation; do
  if ! printf '%s\n' "$ids" | grep -qx "$fd"; then err "Stack Foundation names $fd, which is not in the plan"; continue; fi
  [ "$fd" = "$(printf '%s\n' "$ids" | head -1)" ] || err "Stack Foundation $fd must be the first feature in the plan"
  [ -z "$(fw_feature_ids "$(get "$fd" "Depends on")")" ] || err "Stack Foundation $fd must not depend on another feature"
  for id in $ids; do
    [ "$id" = "$fd" ] || [ -n "$(fw_feature_ids "$(get "$id" "Depends on")")" ] \
      || err "$id has no dependency; with a Foundation every other feature builds on it (Depends on)"
  done
  backed="$backed $fd"
done
[ "$(printf '%s\n' "$foundation" | grep -c .)" -le 1 ] || err "Stack Foundation names more than one feature"

for id in $ids; do
  case " $backed " in *" $id "*) ;; *) err "$id is not backed by any Intent coverage row" ;; esac
done

if [ "$status" = ready ]; then
  for f in owner approved_at; do
    fw_is_placeholder "$(printf '%s\n' "$plan" | fw_fm_field "$f")" && err "frontmatter '$f' is empty or a placeholder"
  done
  printf '%s\n' "$plan" | fw_fm_field approved_at | grep -qE '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' || err "approved_at must be YYYY-MM-DD"
  open=$(section "Open questions" | sed -n 's/^- //p' | while IFS= read -r q; do fw_is_placeholder "$q" || echo "$q"; done)
  [ -z "$open" ] || err "a ready plan has open questions: $(printf '%s' "$open" | tr '\n' ';')"
  if ! printf '%s\n' "$plan" | grep -qx '## Stack'; then
    err "a ready plan has no '## Stack' section"
  else
    for f in Gates Foundation; do
      printf '%s\n' "$stack" | awk -F'\t' -v f="$f" '$1 == f { found = 1 } END { exit !found }' \
        || err "'## Stack' has no '$f' line (Foundation: — when the code already exists)"
    done
    while IFS="$(printf '\t')" read -r f v; do
      [ -n "$f" ] && [ "$f" != Foundation ] && fw_is_placeholder "$v" && err "'## Stack' field '$f' is empty or a placeholder"
    done <<< "$stack"
  fi
fi

if [ "$errors" -gt 0 ]; then
  echo "lint: PLAN.md has $errors problem(s)" >&2; exit 1
fi
echo "lint: PLAN.md OK ($status, $(printf '%s\n' "$ids" | grep -c .) features)"
