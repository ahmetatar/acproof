#!/usr/bin/env bash
# Behaviour tests for the feature workflow (featwrk and the hook). Builds throwaway git repos in a temp dir.
# Usage: bash tests/run.sh   (from the plugin root; runs the python3 on PATH)
# Expected results are written from the workflow rules (README), not from script output.
set -uo pipefail
PKG=$(cd "$(dirname "$0")/.." && pwd -P)   # plugin root
T=$(mktemp -d); T=$(cd "$T" && pwd -P)
trap 'rm -rf "$T"' EXIT
pass=0; failn=0; failed=""
SPEC=docs/features/feature-01-order-search/feature-spec.md
SCEN=docs/features/feature-01-order-search/acceptance/scenarios.md
TASKS=docs/features/feature-01-order-search/tasks.md
PROG=docs/features/feature-01-order-search/progress.md
REPORT=docs/features/feature-01-order-search/evidence/report.md
F=feature/feature-01-order-search
export GIT_AUTHOR_NAME=t GIT_AUTHOR_EMAIL=t@t GIT_COMMITTER_NAME=t GIT_COMMITTER_EMAIL=t@t

check() { # check <name> <expected exit> <cmd...>
  local name=$1 want=$2; shift 2
  local out got
  out=$("$@" 2>&1); got=$?
  if [ "$got" = "$want" ]; then pass=$((pass + 1))
  else failn=$((failn + 1)); failed="$failed\n  $name (want $want, got $got): $(printf '%s' "$out" | tr '\n' ' ' | cut -c1-200)"; fi
}

# check_out <name> <expected exit> <text> <cmd...>: also the output must contain <text>
# (fixed string); "!<text>" means it must not. Used where several rules could fail the same run.
check_out() {
  local name=$1 want=$2 pat=$3; shift 3
  local out got ok=1
  out=$("$@" 2>&1); got=$?
  [ "$got" = "$want" ] || ok=0
  case "$pat" in
    '!'*) printf '%s' "$out" | grep -qF -- "${pat#!}" && ok=0 ;;
    *)    printf '%s' "$out" | grep -qF -- "$pat" || ok=0 ;;
  esac
  if [ "$ok" = 1 ]; then pass=$((pass + 1))
  else failn=$((failn + 1)); failed="$failed\n  $name (want $want + '$pat', got $got): $(printf '%s' "$out" | tr '\n' ' ' | cut -c1-300)"; fi
}

commit() { git add -A && git commit -qm "${1:-c}"; }

# Every task verified with evidence in progress.md.
mark_verified() {
  awk '/^- \*\*Status:\*\*/ { sub(/(todo|in-progress|blocked)$/, "verified") }
       /^- \*\*Evidence:\*\*/ { sub(/—$/, "npm test -- orders/search: passed") } { print }' "$PROG" > p.tmp && mv p.tmp "$PROG"
}
# A passing report for commit <sha> (default HEAD) covering AC-01..AC-04 of the fixture spec.
write_report() {
  local sha=${1:-$(git rev-parse HEAD)} ac
  mkdir -p "$(dirname "$REPORT")"
  { printf -- '---\nfeature: feature-01-order-search\ncommit: %s\nverified_at: 2026-11-20\n---\n' "$sha"
    for ac in AC-01 AC-02 AC-03 AC-04; do
      printf '\n## %s\n- **Result:** pass\n- **Test:** `tests/a.test.js`: passed\n- **Evidence:** step trace, screenshot e2e/%s.png\n- **Auditor:** pass — the test follows the steps\n' "$ac" "$ac"
    done
  } > "$REPORT"
  write_mutations "$sha"
}
# The verify skill's featwrk mutate results for commit <sha>: one caught mutant per AC in src/a.js.
MUTS=docs/features/feature-01-order-search/evidence/mutations.json
write_mutations() {
  local ac
  { printf '{"version": 1, "commit": "%s", "dirty": false,\n' "$1"
    printf ' "baseline": [{"test": "npm test", "exit": 0}], "restored": [{"test": "npm test", "exit": 0}],\n "mutants": [\n'
    for ac in AC-01 AC-02 AC-03 AC-04; do
      printf '  {"name": "%s off by one", "ac": "%s", "file": "src/a.js", "test": "npm test", "find": "a = 1", "replace": "a = 2", "status": "caught", "exit": 1}%s\n' \
        "$ac" "$ac" "$([ $ac = AC-04 ] || echo ,)"
    done
    printf ' ]}\n'
  } > "$MUTS"
}
# set_mutants <jq filter>: change the mutation results
set_mutants() { jq "$1" "$MUTS" > m.tmp && mv m.tmp "$MUTS"; }
# set_field <AC> <field> <value>: change one field of one AC section in the report.
set_field() {
  awk -v a="## $1" -v f="- **$2:**" -v v="$3" '
    /^## / { on = ($0 == a) }
    on && index($0, f) == 1 { $0 = f " " v } { print }' "$REPORT" > r.tmp && mv r.tmp "$REPORT"
}
# Finish the feature the way the verify skill does: report for the code commit, then commit it.
verify_all() { mark_verified; write_report; commit verify; }

# Fresh remote + working clone: the workflow installed on a workflow branch, which becomes
# develop, plus the example feature and a small codebase.
setup() {
  rm -rf "$T/r.git" "$T/w" "$T/other"
  git init -q --bare "$T/r.git"
  git clone -q "$T/r.git" "$T/w" 2>/dev/null
  cd "$T/w" || exit 1
  git checkout -qb workflow/install
  fw install github >/dev/null || exit 1
  git checkout -qb develop
  mkdir -p docs/features .claude/skills/verify && cp -R "$PKG/tests/fixtures/feature-01-order-search" docs/features/
  echo '{}' > .claude/settings.json
  printf -- '---\nname: verify\n---\nStart: npm start\n' > .claude/skills/verify/SKILL.md
  mkdir -p src tests
  echo 'export const a = 1;' > src/a.js
  printf 'test("a", () => {\n  expect(a).toBe(1);\n  expect(b).toBe(2);\n});\n' > tests/a.test.js
  commit init && git push -q origin develop 2>/dev/null
}

# The plugin's featwrk, and the project's vendored copy (what the skills' lint steps and CI run).
fw() { python3 "$PKG/scripts/featwrk" "$@"; }
fwbin() { python3 .feature-workflow/bin/featwrk "$@"; }
# The hook as Claude Code runs it: the command from hooks/hooks.json, in a POSIX shell.
HOOK_CMD=$(jq -r '.hooks.PreToolUse[0].hooks[0].command' "$PKG/hooks/hooks.json")
hook_raw() { printf '%s' "$1" | CLAUDE_PLUGIN_ROOT=$PKG sh -c "$HOOK_CMD"; }
hook() { # hook <tool> <key> <value>   (runs in $T/w)
  hook_raw "$(jq -n --arg t "$1" --arg k "$2" --arg v "$3" --arg c "$PWD" '{tool_name:$t, cwd:$c, tool_input:{($k):$v}}')"
}
guard() { SOURCE_BRANCH=${1:-} fwbin guard; }
# CI mode: run the base branch's copy of the guard, like the pipelines do.
guard_trusted() {
  rm -rf "$T/trusted" && mkdir -p "$T/trusted"
  git archive origin/develop .feature-workflow | tar -x -C "$T/trusted"
  BASE=origin/develop HEAD_REF=HEAD SOURCE_BRANCH=$1 python3 "$T/trusted/.feature-workflow/bin/featwrk" guard
}
feature() { git checkout -q develop && git checkout -qB "$1"; }

# ============================== hook ==============================
setup
feature feature/feature-01-order-search
R=$PWD
check "H01 code edit on feature branch with ready spec is allowed"   0 hook Edit file_path "$R/src/a.js"
check "H02 spec edit blocked"                                        2 hook Edit file_path "$R/$SPEC"
check "H03 spec edit with different case blocked"                    2 hook Edit file_path "$(printf '%s' "$R" | tr '[:lower:]' '[:upper:]')/$SPEC"
ln -s "$R" "$T/link"
check "H04 spec edit through a symlinked path blocked"               2 hook Edit file_path "$T/link/$SPEC"
check "H05 ./ segment blocked"                                       2 hook Edit file_path "$R/./$SCEN"
check "H06 ../ segment blocked"                                      2 hook Edit file_path "$R/src/../$SCEN"
check "H06b ../ through a not-yet-existing dir blocked"            2 hook Write file_path "$R/newdir/../$SCEN"
check "H07 relative path blocked"                                    2 hook Write file_path "$SCEN"
check "H08 NotebookEdit notebook_path into acceptance blocked"       2 hook NotebookEdit notebook_path "$R/docs/features/feature-01-order-search/acceptance/x.ipynb"
check "H08b NotebookEdit notebook_path on code allowed"             0 hook NotebookEdit notebook_path "$R/src/x.ipynb"
check "H09 tasks.md blocked"                                         2 hook Edit file_path "$R/$TASKS"
check "H10 progress.md allowed"                                      0 hook Edit file_path "$R/$PROG"
check "H11 workflow script blocked on feature branch"                2 hook Edit file_path "$R/.feature-workflow/bin/featwrk"
check "H12 .claude/settings.json blocked on feature branch"          2 hook Edit file_path "$R/.claude/settings.json"
check "H13 file outside any repo allowed"                            0 hook Write file_path "$T/outside.txt"
check "H14 new file in new dir allowed"                              0 hook Write file_path "$R/src/new/deep/x.js"
check "H15 missing path blocked (fail closed)"                       2 hook Edit old_string "x"
ln -s "$R/$SPEC" "$R/src/spec-link.md"
check "H16 edit through a symlinked file blocked"                    2 hook Edit file_path "$R/src/spec-link.md"
rm "$R/src/spec-link.md"
mkdir -p "$R/docs/features/feature-01-order-search/evidence" && ln -s ../docs/features/feature-01-order-search/evidence "$R/src/k"
check "H17 ../ after a symlinked dir resolves physically and is blocked" 2 hook Edit file_path "$R/src/k/../acceptance/scenarios.md"
rm "$R/src/k"
check "H18 other feature's folder blocked on a feature branch"  2 hook Edit file_path "$R/docs/features/feature-02-other/progress.md"

# Bash brake
check "H20 sed -i on spec blocked"                  2 hook Bash command "sed -i '' 's/a/b/' $SPEC"
check "H21 redirect into scenarios blocked"         2 hook Bash command "echo x > $SCEN"
check "H22 git mv of acceptance blocked"            2 hook Bash command "git mv $SCEN notes.md"
check "H23 rm workflow file blocked"                2 hook Bash command "rm .feature-workflow/config.env"
check "H24 reading spec from base allowed"          0 hook Bash command "git show origin/develop:$SPEC"
check "H25 reading spec with stderr/devnull allowed" 0 hook Bash command "cat $SPEC 2>&1 >/dev/null"
check "H26 unrelated write allowed"                 0 hook Bash command "echo hi > src/b.js && npm test"
check "H27 uppercase name in python write blocked"  2 hook Bash command "python3 -c 'open(\"docs/features/x/FEATURE-SPEC.MD\",\"w\")'"
check "H28 hand-written JSON (escaped quotes) still blocks Bash" 2 hook_raw '{"tool_name":"Bash","tool_input":{"command":"echo \"x\" > '"$SCEN"'"}}'
check "H29 hand-written JSON without cwd still blocks Edit" 2 hook_raw '{"tool_name":"Edit","tool_input":{"file_path":"'"$R/$SPEC"'"}}'
check "H29b write on a later line of a multi-line command blocked" 2 hook Bash command "$(printf 'npm test\necho x > %s' "$SCEN")"
check "H29c a tool the hook does not check is allowed" 0 hook Read file_path "$R/$SPEC"

# Branch kinds
feature spec/feature-01-order-search
check "H30 spec branch: spec edit allowed"           0 hook Edit file_path "$R/$SPEC"
check "H31 spec branch: code edit blocked"           2 hook Edit file_path "$R/src/a.js"
check "H32 spec branch: Bash on spec allowed"        0 hook Bash command "sed -i '' s/a/b/ $SPEC"
feature workflow/update-guard
check "H33 workflow branch: workflow edit allowed"   0 hook Edit file_path "$R/.feature-workflow/bin/featwrk"
check "H34 workflow branch: code edit blocked"       2 hook Edit file_path "$R/src/a.js"
check "H35 workflow branch: spec edit blocked"       2 hook Edit file_path "$R/$SPEC"
feature hotfix/crash
check "H36 ungated branch: code edit allowed"        0 hook Edit file_path "$R/src/a.js"
check "H37 ungated branch: spec edit blocked"        2 hook Edit file_path "$R/$SPEC"
feature fix/whatever
check "H38 unknown branch prefix: code edit blocked" 2 hook Edit file_path "$R/src/a.js"
git checkout -q develop
check "H39 base branch: code edit blocked"           2 hook Edit file_path "$R/src/a.js"
feature feature/feature-99-missing
check "H40 feature without spec on base blocked"     2 hook Edit file_path "$R/src/a.js"

# Spec status and stale ref
git checkout -q develop
sed -i.bak 's/^status: ready/status: draft/' "$SPEC" && rm "$SPEC.bak" && commit draft && git push -q origin develop 2>/dev/null
feature feature/feature-01-order-search
check "H41 draft spec on base blocks code edit"      2 hook Edit file_path "$R/src/a.js"
git clone -q "$T/r.git" "$T/other" 2>/dev/null
( cd "$T/other" && git checkout -q develop && sed -i.bak 's/^status: draft/status: ready/' "$SPEC" && rm "$SPEC.bak" && commit ready && git push -q origin develop 2>/dev/null )
check "H42 stale local ref: hook fetches and allows" 0 hook Edit file_path "$R/src/a.js"

# Rebase in progress on a feature branch still counts as that feature branch
git checkout -q develop && git pull -q origin develop 2>/dev/null
feature feature/feature-01-order-search
echo 'feature' > src/c.js && commit f1
git checkout -q develop && echo 'develop' > src/c.js && commit d1 && git push -q origin develop 2>/dev/null
git checkout -q feature/feature-01-order-search
git rebase -q develop >/dev/null 2>&1
check "H43 rebase in progress: code edit allowed"    0 hook Edit file_path "$R/src/c.js"
check "H44 rebase in progress: spec edit blocked"    2 hook Edit file_path "$R/$SPEC"
git rebase --abort

# ============================== guard ==============================
setup
feature feature/feature-01-order-search
echo 'export const b = 2;' > src/b.js; commit code; verify_all
check "G01 verified feature PR with code only passes"   0 guard feature/feature-01-order-search
echo x >> "$SPEC"; commit spec
check_out "G02 feature PR changing spec fails"          1 "locked files change only" guard feature/feature-01-order-search
feature feature/feature-01-order-search
git mv "$SCEN" notes.md; commit mv
check_out "G03 rename of acceptance file fails" 1 "locked files change only" guard feature/feature-01-order-search
feature feature/feature-01-order-search
git rm -q "$SPEC"; commit rm
check_out "G04 deleting spec fails" 1 "locked files change only" guard feature/feature-01-order-search
feature feature/feature-01-order-search
echo x >> "$TASKS"; commit tasks
check_out "G05 changing tasks.md fails" 1 "locked files change only" guard feature/feature-01-order-search
feature feature/feature-01-order-search
printf '#!/usr/bin/env python3\nprint("OK")\n' > .feature-workflow/bin/featwrk; echo x >> "$SPEC"; commit tamper
check_out "G06 tampered guard in PR: trusted base copy fails" 1 "locked files change only" guard_trusted feature/feature-01-order-search
feature feature/feature-01-order-search
echo x >> .github/workflows/feature-workflow.yml; commit wf
check_out "G07 feature PR changing CI workflow file fails" 1 "workflow files change only" guard feature/feature-01-order-search

feature spec/feature-01-order-search
echo '- note' >> "$PROG"; commit d
check "G08 spec PR inside features dir passes"          0 guard spec/feature-01-order-search
echo x > src/z.js; commit z
check "G09 spec PR touching code fails"                 1 guard spec/feature-01-order-search
feature spec/feature-01-order-search
awk '/^## AC-04/{exit} {print}' "$SCEN" > s.tmp && mv s.tmp "$SCEN"; commit noscenario
check "G10 spec PR: ready spec missing an AC scenario fails lint" 1 guard spec/feature-01-order-search
feature spec/feature-01-order-search
sed -i.bak 's/^\(- \*\*Covers AC:\*\*\) AC-03$/\1 —/' "$TASKS" && rm "$TASKS.bak"; commit uncovered
check "G11 spec PR: AC not covered by any task fails"   1 guard spec/feature-01-order-search
feature spec/feature-01-order-search
sed -i.bak 's/^owner: .*/owner: <human who approves the spec>/' "$SPEC" && rm "$SPEC.bak"; commit owner
check "G12 spec PR: ready spec with placeholder owner fails" 1 guard spec/feature-01-order-search
feature spec/feature-02-other
cp -R "$PKG/skills/spec/templates" docs/features/feature-01-other
sed -i.bak 's/feature-NN-slug/feature-01-other/' docs/features/feature-01-other/feature-spec.md && rm docs/features/feature-01-other/feature-spec.md.bak
commit clash
check "G13 spec PR reusing a feature number fails"      1 guard spec/feature-02-other
feature spec/feature-02-other
cp -R "$PKG/skills/spec/templates" docs/features/feature-02-other
sed -i.bak 's/feature-NN-slug/feature-02-other/' docs/features/feature-02-other/feature-spec.md && rm docs/features/feature-02-other/feature-spec.md.bak
commit new
check "G14 spec PR adding a new draft feature passes"   0 guard spec/feature-02-other

feature workflow/tweak
echo '# x' >> .feature-workflow/bin/featwrk; commit w
check "G15 workflow PR changing workflow files passes"  0 guard workflow/tweak
echo x > src/w.js; commit w2
check "G16 workflow PR touching code fails"             1 guard workflow/tweak
feature fix/thing
echo x > src/f.js; commit f
check "G17 unknown branch prefix fails"                 1 guard fix/thing
feature hotfix/thing
echo x > src/h.js; commit h
check "G18 ungated PR with code passes"                 0 guard hotfix/thing
echo x >> "$SPEC"; commit h2
check "G19 ungated PR changing spec fails"              1 guard hotfix/thing

# Test guard
feature feature/feature-01-order-search
git rm -q tests/a.test.js; commit
check_out "G20 deleting an existing test fails"         1 "test file deleted" guard feature/feature-01-order-search
feature feature/feature-01-order-search
sed -i.bak 's/^test(/test.skip(/' tests/a.test.js && rm tests/a.test.js.bak; commit
check_out "G21 skipping an existing test fails"         1 "disabled or focused" guard feature/feature-01-order-search
feature feature/feature-01-order-search
sed -i.bak '/expect(b)/d' tests/a.test.js && rm tests/a.test.js.bak; commit
check_out "G22 removing an assertion fails"             1 "lost assertions" guard feature/feature-01-order-search
feature feature/feature-01-order-search
sed -i.bak 's/toBe(2)/toEqual(2)/' tests/a.test.js && rm tests/a.test.js.bak; commit; verify_all
check "G23 rewriting an assertion (same count) passes"  0 guard feature/feature-01-order-search
feature feature/feature-01-order-search
printf 'test("n", () => { expect(1).toBe(1); });\n' > tests/new.test.js; commit; verify_all
check "G24 adding a new test passes"                    0 guard feature/feature-01-order-search
printf 'test.only("n", () => {});\n' > tests/new2.test.js; commit
check_out "G25 adding a focused (.only) test fails"     1 "disabled or focused" guard feature/feature-01-order-search
feature feature/feature-01-order-search
printf '[Fact(Skip = "flaky")]\npublic void A() { Assert.True(true); }\n' > tests/ATests.cs; commit
check_out "G25b a disable marker matched by a POSIX class in config.env fails" 1 "disabled or focused" guard feature/feature-01-order-search
feature hotfix/tests
git rm -q tests/a.test.js; commit
check "G26 ungated PR deleting a test fails"            1 guard hotfix/tests
feature feature/feature-01-order-search
git mv tests/a.test.js src/a-old.js; commit
check_out "G28 moving a test out of the test paths fails" 1 "test file deleted" guard feature/feature-01-order-search
git checkout -q develop
sed -i.bak 's#^allow_test_changes:.*#allow_test_changes: tests/a.*#' "$SPEC" && rm "$SPEC.bak"; commit allow && git push -q origin develop 2>/dev/null
feature feature/feature-01-order-search
git rm -q tests/a.test.js; commit; verify_all
check "G27 deletion allowed by allow_test_changes on base passes" 0 guard feature/feature-01-order-search
git checkout -q develop
sed -i.bak 's#^allow_test_changes:.*#allow_test_changes: tests/*#' "$SPEC" && rm "$SPEC.bak"
mkdir -p tests/e2e && printf 'test("k", () => { expect(1).toBe(1); });\n' > tests/keep.test.js && cp tests/keep.test.js tests/e2e/x.spec.ts
commit allow2 && git push -q origin develop 2>/dev/null
feature feature/feature-01-order-search
git rm -q tests/a.test.js tests/e2e/x.spec.ts; commit; verify_all
check "G27b allow_test_changes glob is a pattern, not a filesystem match" 0 guard feature/feature-01-order-search

setup
git checkout -q develop
printf 'test("u", () => { expect(1).toBe(1); });\n' > "tests/ü.test.js"; commit uml && git push -q origin develop 2>/dev/null
feature feature/feature-01-order-search
git rm -q "tests/ü.test.js"; commit
check_out "G29 deleting a test with a non-ASCII name fails"  1 "test file deleted: tests/ü.test.js" guard feature/feature-01-order-search
feature feature/feature-01-order-search
mkdir -p ".claude/skills/ç" && echo x > ".claude/skills/ç/SKILL.md"; commit
check_out "G29b adding a non-ASCII workflow path fails"      1 "workflow files change only" guard feature/feature-01-order-search
feature feature/feature-01-order-search
echo x > 'src/a"b.js'; commit
check_out "G29c a path git must quote is refused"            1 "not supported" guard feature/feature-01-order-search
feature feature/feature-01-order-search
mkdir -p .github/workflows && printf 'on: pull_request\njobs:\n  guard:\n    runs-on: ubuntu-latest\n    steps: [{run: "true"}]\n' > .github/workflows/x.yml; commit
check_out "G29d feature PR adding another CI workflow fails" 1 "workflow files change only" guard feature/feature-01-order-search

# Spec status and progress
setup
git checkout -q develop
sed -i.bak 's/^status: ready/status: draft/' "$SPEC" && rm "$SPEC.bak"; commit draft && git push -q origin develop 2>/dev/null
feature feature/feature-01-order-search
echo x > src/q.js; commit
check_out "G30 feature PR with draft spec on base fails" 1 "must be 'ready'" guard feature/feature-01-order-search
setup
feature feature/feature-01-order-search
awk '/^## T-01/{t=1} /^## T-02/{t=0} t && /Status/{sub(/todo/,"verified")} {print}' "$PROG" > p.tmp && mv p.tmp "$PROG"; commit
check_out "G31 verified task without evidence fails"   1 "T-01 is 'verified' in progress.md but has no Evidence" guard feature/feature-01-order-search
awk '/^## T-01/{t=1} /^## T-02/{t=0} t && /Evidence/{sub(/—/,"npm test -- orders/search: 3 passed")} {print}' "$PROG" > p.tmp && mv p.tmp "$PROG"; commit
check_out "G32 verified task with evidence: no evidence failure" 1 "!T-01 is 'verified' in progress.md but has no Evidence" guard feature/feature-01-order-search
awk '/^## T-04/{t=1} t && /Status/{sub(/todo/,"verified")} t && /Evidence/{sub(/—/,"e2e passed")} {print}' "$PROG" > p.tmp && mv p.tmp "$PROG"; commit
check_out "G33 verified task with unverified dependency fails" 1 "T-04 is 'verified' but its dependency T-02" guard feature/feature-01-order-search
feature feature/feature-01-order-search
mkdir -p docs/features/feature-02-other && echo x > docs/features/feature-02-other/progress.md; commit
check_out "G34 feature PR changing another feature's folder fails" 1 "only its own folder" guard feature/feature-01-order-search

# Feature verification (verify skill → evidence/report.md)
setup
feature $F
echo 'export const b = 2;' > src/b.js; commit code
check_out "V01 feature PR with unverified tasks fails"        1 "T-01 is 'todo'; a feature PR needs every task verified" guard $F
mark_verified; commit progress
check_out "V02 all tasks verified, no report fails"            1 "no verification report" guard $F
write_report "$(git rev-parse HEAD~1)"; commit verify
check "V03 report for the code commit passes"                  0 guard $F
check "V03b trusted base copy agrees"                          0 guard_trusted $F
ok=$(git rev-parse HEAD)
echo '- 2026-11-20 — migration needed? → yes, run it at night' >> "$PROG"; commit notes
check "V04 progress changed after verification passes"         0 guard $F
echo 'x' > docs/features/feature-01-order-search/notes.md; commit other
check_out "V04b other feature file changed after verification fails" 1 "code changed after the verified commit" guard $F
git reset -q --hard HEAD~1
echo 'export const c = 3;' > src/b.js; commit fix
check_out "V05 code changed after verification fails"          1 "code changed after the verified commit" guard $F
git reset -q --hard "$ok"
printf 'test("x", () => { expect(1).toBe(1); });\n' > tests/later.test.js; commit
check_out "V06 test added after verification fails"            1 "code changed after the verified commit" guard $F
git reset -q --hard "$ok"
write_report "$(git commit-tree "HEAD^{tree}" -m elsewhere)"; commit
check_out "V07 report for a commit outside the branch fails"   1 "is not in this branch's history" guard $F
git reset -q --hard "$ok"
write_report '<verified commit: git rev-parse HEAD>'; commit
check_out "V08 report with placeholder commit fails"           1 "must be the full commit SHA" guard $F
git reset -q --hard "$ok"
write_report HEAD; commit; echo 'export const c = 3;' > src/b.js; commit fix
check_out "V08b report commit given as a ref name (HEAD) fails" 1 "must be the full commit SHA" guard $F
git reset -q --hard "$ok"
awk '/^- \*\*Decision needed:\*\*/ { $0 = "- **Decision needed:** add an index on orders?" } { print }' "$PROG" > p.tmp && mv p.tmp "$PROG"; commit
check_out "V08c open Handover fails"                           1 "open Handover" guard $F
git reset -q --hard "$ok"
set_field AC-01 Evidence 'p95 < 200ms, rows > 0, body `Map<K,V>`'; commit
check "V11b evidence containing < and > is real evidence"      0 guard $F
git reset -q --hard "$ok"
set_field AC-01 Evidence '`<step trace, screenshot path>`'; commit
check_out "V11c template placeholder evidence fails"           1 "AC-01 has no Evidence" guard $F
git reset -q --hard "$ok"
awk '/^## AC-04/{exit} {print}' "$REPORT" > r.tmp && mv r.tmp "$REPORT"; commit
check_out "V09 report missing an AC fails"                     1 "AC-04 result in the report is 'missing'" guard $F
git reset -q --hard "$ok"
set_field AC-02 Result fail; commit
check_out "V10 failing AC fails"                               1 "AC-02 result in the report is 'fail'" guard $F
git reset -q --hard "$ok"
set_field AC-01 Evidence —; commit
check_out "V11 AC without evidence fails"                      1 "AC-01 has no Evidence" guard $F
git reset -q --hard "$ok"
set_field AC-03 Auditor "insufficient-evidence — no screenshot"; commit
check_out "V12 auditor verdict other than pass fails"           1 "AC-03 auditor verdict" guard $F
git reset -q --hard "$ok"
set_field AC-03 Auditor "Pass — ok"; commit
check "V13 auditor verdict Pass (any case) passes"              0 guard $F
git reset -q --hard "$ok"
rm "$MUTS"; commit
check_out "V15 report without mutation results fails"          1 "no mutation results" guard $F
git reset -q --hard "$ok"
set_mutants ".commit = \"$(git rev-parse HEAD~3)\""; commit
check_out "V16 mutation results for another commit fail"       1 "mutation results are for commit" guard $F
git reset -q --hard "$ok"
set_mutants '.dirty = true'; commit
check_out "V17 mutation results with uncommitted changes fail" 1 "uncommitted changes" guard $F
git reset -q --hard "$ok"
set_mutants '.mutants[1].status = "survived"'; commit
check_out "V18 survived mutant fails"                          1 "mutant 'AC-02 off by one' (AC-02) is 'survived'" guard $F
git reset -q --hard "$ok"
set_mutants '.mutants |= map(select(.ac != "AC-03"))'; commit
check_out "V19 AC without a mutant fails"                      1 "AC-03 has no caught mutant" guard $F
git reset -q --hard "$ok"
set_mutants '.mutants[0].find = "b = 9"'; commit
check_out "V20 mutant whose code is not at the verified commit fails" 1 "not exactly once in src/a.js" guard $F
git reset -q --hard "$ok"
set_mutants '.mutants[0].file = "tests/a.test.js" | .mutants[0].find = "toBe(1)"'; commit
check_out "V21 mutant planted in a test file fails"            1 "it is a test file" guard $F
git reset -q --hard "$ok"
set_mutants '.restored[0].exit = 1'; commit
check_out "V22 restored code failing its tests fails"          1 "the restored test runs did not all pass" guard $F
git reset -q --hard "$ok"
echo '{"commit": "x"}' > "$MUTS"; commit
check_out "V23 hand-written mutation file fails"               1 "not featwrk mutate output" guard $F
git reset -q --hard "$ok"
git checkout -q develop && echo 'develop' > src/d.js && commit d && git push -q origin develop 2>/dev/null
git checkout -q $F && git rebase -q develop >/dev/null 2>&1
check_out "V14 rebase after verification fails"                1 "is not in this branch's history" guard $F

# ============================== mutate ==============================
# featwrk mutate in a repo without the workflow (other projects use it too), then in a workflow repo.
rm -rf "$T/m" && git init -q "$T/m" && cd "$T/m"
printf 'function ok(n) {\n  return n > 0;\n}\n' > calc.js
# The "test" reads the code: it passes only while ok() still says "n > 0".
printf '#!/bin/sh\ngrep -q "return n > 0;" calc.js || { echo "FAIL positive numbers"; exit 1; }\n' > t.sh
commit init
orig=$(cat calc.js)
# mblock <name> <test> <find> <replace> [extra field line]
mblock() { printf '## %s\nfile: calc.js\ntest: %s\n%b<<<\n%s\n===\n%s\n>>>\n\n' "$1" "$2" "${5:+$5\n}" "$3" "$4"; }
mblock boundary "sh t.sh" "  return n > 0;" "  return n >= 0;" "ac: AC-01" > m.md
check_out "M01 caught mutant: exit 0"                          0 "1 of 1 mutants caught" fw mutate m.md
check     "M02 code restored byte for byte"                     0 test "$(cat calc.js)" = "$orig"
check     "M03 results: caught, for HEAD, clean"                0 jq -e --arg c "$(git rev-parse HEAD)" \
  '.commit == $c and .dirty == false and .mutants[0].status == "caught" and .mutants[0].ac == "AC-01" and .baseline[0].exit == 0 and .restored[0].exit == 0' m.json
mblock "not tested" "true" "function ok(n)" "function ok(m)" > m.md
check_out "M04 survived mutant: exit 1"                        1 "survived" fw mutate m.md
check     "M04b survived recorded"                              0 jq -e '.mutants[0].status == "survived"' m.json
mblock missing "sh t.sh" "return n < 0;" "return 1;" > m.md
check_out "M05 find text not in the file: exit 2, no run"      2 "occurs 0 times" fw mutate m.md
printf 'a\na\n' > two.txt && commit two
printf '## twice\nfile: two.txt\ntest: true\n<<<\na\n===\nb\n>>>\n' > m.md
check_out "M06 ambiguous find text: exit 2"                    2 "occurs 2 times" fw mutate m.md
mblock boundary "exit 1" "  return n > 0;" "  return n >= 0;" > m.md
check_out "M07 failing baseline: exit 2"                       2 "must pass before any mutant" fw mutate m.md
check     "M07b nothing changed"                                0 test "$(cat calc.js)" = "$orig"
mblock boundary "sh t.sh" "  return n > 0;" "  return n >= 0;" "expect: zero is not positive" > m.md
check_out "M08 test failed without the expected output"        1 "other-failure" fw mutate m.md
mblock boundary "sh t.sh" "  return n > 0;" "  return n >= 0;" "expect: FAIL positive numbers" > m.md
check     "M08b expected output present: caught"                0 fw mutate m.md
mblock slow 'grep -q ">= 0" calc.js && sleep 5; exit 0' "  return n > 0;" "  return n >= 0;" > m.md
check_out "M09 hanging test is killed: timeout"                1 "timeout" fw mutate m.md --timeout 1
check     "M09b restored after the timeout"                     0 test "$(cat calc.js)" = "$orig"
mblock killed 'grep -q ">= 0" calc.js && kill -TERM $PPID; sleep 1; exit 0' "  return n > 0;" "  return n >= 0;" > m.md
check_out "M10 SIGTERM mid-run: restored, exit 130"            130 "every file restored" fw mutate m.md
check     "M10b restored after SIGTERM"                         0 test "$(cat calc.js)" = "$orig"
echo '// wip' >> calc.js; wip=$(cat calc.js)
mblock boundary "sh t.sh" "  return n > 0;" "  return n >= 0;" > m.md
check     "M11 uncommitted code: still runs"                    0 fw mutate m.md
check     "M11b ... recorded as dirty"                          0 jq -e '.dirty == true' m.json
check     "M11c ... and the uncommitted code restored"          0 test "$(cat calc.js)" = "$wip"
git checkout -q -- calc.js
printf '## a\nfile: calc.js\ntest: true\n' > m.md
check_out "M12 block without <<< === >>>: exit 2"              2 "block is missing" fw mutate m.md
check_out "M13 help documents the manifest format"             0 "exactly once" fw mutate --help
# In a workflow repo: the manifest and results live in evidence/ untracked; locked, workflow and test files are refused.
setup
feature $F
E=docs/features/feature-01-order-search/evidence && mkdir -p $E
printf '## spec\nfile: %s\ntest: true\n<<<\nstatus: ready\n===\nstatus: draft\n>>>\n' "$SPEC" > $E/mutations.md
check_out "M14 spec file refused"                              2 "spec or feature file" fw mutate $E/mutations.md
printf '## t\nfile: tests/a.test.js\ntest: true\n<<<\ntoBe(1)\n===\ntoBe(3)\n>>>\n' > $E/mutations.md
check_out "M15 test file refused"                              2 "it is a test file" fw mutate $E/mutations.md
printf '## c\nfile: .feature-workflow/config.env\ntest: true\n<<<\nFW_MAX_ATTEMPTS=3\n===\nFW_MAX_ATTEMPTS=9\n>>>\n' > $E/mutations.md
check_out "M16 workflow file refused"                          2 "workflow file" fw mutate $E/mutations.md
printf '## a\nac: AC-01\nfile: src/a.js\ntest: grep -q "a = 1" src/a.js\n<<<\na = 1\n===\na = 2\n>>>\n' > $E/mutations.md
check     "M17 code file: caught"                               0 fw mutate $E/mutations.md
check     "M17b manifest and results next to it do not count as uncommitted" 0 jq -e '.dirty == false' $E/mutations.json
check     "H53 featwrk run through Bash on a feature branch allowed" 0 hook Bash command "python3 .feature-workflow/bin/featwrk mutate $E/mutations.md"
check     "H54 the plugin's featwrk under ~/.claude allowed"   0 hook Bash command "python3 \"$HOME/.claude/plugins/cache/x/skills/verify/../../scripts/featwrk\" plan status"
check     "H55 a write chained after featwrk still blocked"    2 hook Bash command "python3 .feature-workflow/bin/featwrk plan status; echo x > .feature-workflow/config.env"

# ============================== lint + new-feature ==============================
setup
check "L01 example feature lints clean"                0 fwbin lint spec feature-01-order-search
sed -i.bak 's/^\(- \*\*Depends on:\*\*\) T-01$/\1 T-09/' "$TASKS" && rm "$TASKS.bak"
check_out "L01b Depends on an unknown task fails"     1 "depends on T-09" fwbin lint spec feature-01-order-search
git checkout -q -- "$TASKS"
check "L02 template-based draft lints clean"           0 bash -c "cp -R "$PKG/skills/spec/templates" docs/features/feature-05-x && sed -i.bak 's/feature-NN-slug/feature-05-x/' docs/features/feature-05-x/feature-spec.md && python3 .feature-workflow/bin/featwrk lint spec feature-05-x"
rm -rf docs/features/feature-05-x
mv .claude/skills/verify "$T/verify.bak"
check_out "L04 e2e scenario without a project verify skill fails" 1 "AC-01 is an e2e scenario" fwbin lint spec feature-01-order-search
sed -i.bak 's/^\(- \*\*Type:\*\*\) e2e$/\1 integration/' "$SCEN" && rm "$SCEN.bak"
check_out "L05 e2e only in the spec's Verification column still needs the verify skill" 1 "AC-01 is an e2e scenario" fwbin lint spec feature-01-order-search
sed -i.bak 's/| e2e |$/| integration |/' "$SPEC" && rm "$SPEC.bak"
check "L06 no e2e scenario: no project verify skill needed" 0 fwbin lint spec feature-01-order-search
git checkout -q -- "$SCEN" "$SPEC"
sed -i.bak 's/^\(- \*\*Type:\*\*\) e2e$/\1 E2E (Playwright)/' "$SCEN" && rm "$SCEN.bak"
sed -i.bak 's/| e2e |$/| integration |/' "$SPEC" && rm "$SPEC.bak"
check_out "L07 e2e spelled differently still needs the verify skill" 1 "AC-01 is an e2e scenario" fwbin lint spec feature-01-order-search
git checkout -q -- "$SCEN" "$SPEC"
sed -i.bak 's/^\(- \*\*Type:\*\*\) e2e$/\1 integration/' "$SCEN" && rm "$SCEN.bak"
sed -i.bak 's/^| AC-01 | Searching a valid ID/| AC-01 | `npm run test:e2e` passes; searching a valid ID/; s/| e2e |$/| integration |/' "$SPEC" && rm "$SPEC.bak"
check     "L08 e2e named only in the criterion text: no verify skill needed" 0 fwbin lint spec feature-01-order-search
git checkout -q -- "$SCEN" "$SPEC" && mv "$T/verify.bak" .claude/skills/verify
check "N01 invalid slug rejected"                      1 fw spec new 'a/b'
check "N02 uppercase slug rejected"                    1 fw spec new 'Order'
git checkout -q -b spec/feature-07-elsewhere && git push -q origin spec/feature-07-elsewhere 2>/dev/null && git checkout -q develop && git branch -qD spec/feature-07-elsewhere
check "N03 new feature created"                        0 fw spec new search-v2
check "N04 numbering skips numbers used by remote branches" 0 test -f docs/features/feature-08-search-v2/feature-spec.md
check "N05 on the new spec branch"                     0 test "$(git branch --show-current)" = spec/feature-08-search-v2
check "N06 placeholders replaced"                      0 grep -q '^id: feature-08-search-v2 ' docs/features/feature-08-search-v2/feature-spec.md
git checkout -q develop
check_out "N07 existing number on base rejected"      1 "already exists" fw spec new order-search 1
check "N08 rejected run stays on the current branch"  0 test "$(git branch --show-current)" = develop

# ============================== plan ==============================
PLAN=docs/features/PLAN.md
INTENT=docs/features/INTENT.md
F2=feature-02-order-export
# The workflow plus a ready plan on develop: feature-01 (fixture) → feature-02 (copy of the fixture) → feature-05 (no spec).
setup_plan() {
  setup
  git checkout -q develop
  cp "$PKG/tests/fixtures/plan/INTENT.md" "$PKG/tests/fixtures/plan/PLAN.md" docs/features/
  cp -R docs/features/feature-01-order-search docs/features/$F2
  find docs/features/$F2 -type f | while IFS= read -r f; do sed -i.bak "s/feature-01-order-search/$F2/g" "$f" && rm "$f.bak"; done
  commit plan && git push -q origin develop 2>/dev/null
}
lint_plan() { fwbin lint plan "$@"; }
# edit_plan <sed expression>: change PLAN.md in the working tree
edit_plan() { sed -i.bak "$1" "$PLAN" && rm "$PLAN.bak"; }
# merge_report <id>: the feature's PR merged into develop, report included
merge_report() {
  git checkout -q develop && mkdir -p "docs/features/$1/evidence"
  printf -- '---\nfeature: %s\ncommit: %s\n---\n' "$1" "$(git rev-parse HEAD)" > "docs/features/$1/evidence/report.md"
  commit "merge $1" && git push -q origin develop 2>/dev/null
}

setup_plan
check     "P01 fixture plan lints"                                   0 lint_plan
check     "P01b plan lints on a ref"                                  0 lint_plan origin/develop
edit_plan 's/^- \*\*Depends on:\*\* —$/- **Depends on:** feature-02-order-export/'
check_out "P02 dependency on a later feature fails"                   1 "not a feature listed before it" lint_plan
git checkout -q -- "$PLAN"
edit_plan '/^## feature-02/,/^## feature-05/ s/^- \*\*Depends on:\*\* .*/- **Depends on:** —/'
check_out "P03 Uses without Depends on fails"                         1 "uses feature-01-order-search but does not list it" lint_plan
git checkout -q -- "$PLAN"
edit_plan '/feature-05-audit-log, /s/feature-05-audit-log, //'
check_out "P04 feature without an intent row fails"                   1 "feature-05-audit-log is not backed" lint_plan
git checkout -q -- "$PLAN"
edit_plan 's/| out of scope: the intent defers it |/| feature-09-tracking |/'
check_out "P05 intent row naming a feature not in the plan fails"     1 "feature-09-tracking, which is not in the plan" lint_plan
git checkout -q -- "$PLAN"
edit_plan 's/| out of scope: the intent defers it |/| later |/'
check_out "P05b intent row without feature or out-of-scope reason fails" 1 "out of scope: <reason>" lint_plan
git checkout -q -- "$PLAN"
edit_plan 's/^- —$/- Can admins delete audit entries?/'
check_out "P06 ready plan with an open question fails"                1 "open questions" lint_plan
edit_plan 's/^status: ready/status: draft/'
check     "P06b draft plan with an open question lints"               0 lint_plan
git checkout -q -- "$PLAN"
printf '<!-- x -->\n# Intent\n\n<the human words>\n' > "$INTENT"
check_out "P07 intent without text fails"                             1 "no intent text" lint_plan
git checkout -q -- "$INTENT"
edit_plan 's/feature-05-audit-log/feature-01-audit-log/g'
check_out "P08 plan number used by another feature folder fails"      1 "already used by the folder feature-01-order-search" lint_plan
git checkout -q -- "$PLAN"
edit_plan 's/^## feature-05-audit-log:/## feature-05-Audit_Log:/'
check_out "P09 malformed feature heading fails"                       1 "must be '## feature-NN-slug: Title'" lint_plan
git checkout -q -- "$PLAN"
edit_plan '/^- \*\*Scope:\*\* CSV/s/:\*\* .*/:** —/'
check_out "P10 feature without Scope fails"                           1 "feature-02-order-export has no Scope" lint_plan
git checkout -q -- "$PLAN"
awk '/^## Stack$/ { skip = 1; next } skip && /^## / { skip = 0 } !skip' "$PLAN" > p.tmp && mv p.tmp "$PLAN"
check_out "P11 ready plan without a Stack fails"                      1 "a ready plan has no '## Stack' section" lint_plan
edit_plan 's/^status: ready/status: draft/'
check     "P11b draft plan without a Stack lints"                     0 lint_plan
git checkout -q -- "$PLAN"
edit_plan 's/^- \*\*Gates:\*\* .*/- **Gates:** <commands>/'
check_out "P12 ready plan with a placeholder in the Stack fails"      1 "field 'Gates' is empty or a placeholder" lint_plan
git checkout -q -- "$PLAN"
edit_plan '/^- \*\*Gates:\*\*/d'
check_out "P12b ready plan without Gates fails"                       1 "'## Stack' has no 'Gates' line" lint_plan
git checkout -q -- "$PLAN"
edit_plan 's/^- \*\*Foundation:\*\* .*/- **Foundation:** feature-00-foundation/'
check_out "P13 Foundation naming a feature not in the plan fails"     1 "Stack Foundation names feature-00-foundation, which is not in the plan" lint_plan
git checkout -q -- "$PLAN"

# lint-spec against the plan
cp -R docs/features/$F2 docs/features/feature-03-unplanned
sed -i.bak "s/$F2/feature-03-unplanned/g" docs/features/feature-03-unplanned/feature-spec.md && rm docs/features/feature-03-unplanned/feature-spec.md.bak
check_out "L10 feature not in the plan fails lint"                    1 "not in docs/features/PLAN.md" fwbin lint spec feature-03-unplanned
sed -i.bak 's/^status: ready/status: done/' docs/features/feature-03-unplanned/feature-spec.md && rm docs/features/feature-03-unplanned/feature-spec.md.bak
check     "L11 done feature not in the plan lints (built before the plan)" 0 fwbin lint spec feature-03-unplanned
rm -rf docs/features/feature-03-unplanned
edit_plan 's/^status: ready/status: draft/'
check_out "L12 ready spec against a draft plan fails"                 1 "is not ready" fwbin lint spec $F2
git checkout -q -- "$PLAN"
check     "L13 ready spec whose dependency has a ready spec lints"   0 fwbin lint spec $F2
sed -i.bak 's/^status: ready/status: draft/' "$SPEC" && rm "$SPEC.bak"
check_out "L14 ready spec whose dependency spec is a draft fails"     1 "plan dependency feature-01-order-search has no ready spec" fwbin lint spec $F2
git checkout -q -- "$SPEC"

# guard
feature spec/plan
edit_plan 's/CSV export of the search result/CSV and XLSX export of the search result/'; commit
check     "G40 spec/plan PR with a linting plan passes"               0 guard spec/plan
edit_plan 's/^- \*\*Uses:\*\* feature-02-order-export: .*/- **Uses:** feature-01-order-search: x/'; commit
check_out "G41 spec/plan PR with a plan that does not lint fails"     1 "PLAN.md does not lint" guard spec/plan
feature spec/plan
printf '\nAlso a dark mode.\n' >> "$INTENT"; edit_plan 's/^approved_at: .*/approved_at: soon/'; commit
check_out "G41b changing only INTENT.md still lints the plan"         1 "PLAN.md does not lint" guard spec/plan
feature feature/feature-01-order-search
echo x >> "$PLAN"; commit
check_out "G42 feature PR changing PLAN.md fails"                     1 "locked files change only" guard feature/feature-01-order-search
feature feature/feature-01-order-search
echo x >> "$INTENT"; commit
check_out "G42b feature PR changing INTENT.md fails"                  1 "locked files change only" guard feature/feature-01-order-search
feature spec/plan
cp "$PLAN" docs/features/PLAN.draft.md; commit
check_out "G42c spec/plan PR adding a plan copy next to PLAN.md fails" 1 "may change only docs/features/INTENT.md and docs/features/PLAN.md" guard spec/plan
feature spec/plan
mkdir -p docs/features/feature-01-order-search/notes && echo x > docs/features/feature-01-order-search/notes/n.md; commit
check_out "G42d spec/plan PR changing a feature folder fails"         1 "may change only docs/features/INTENT.md" guard spec/plan
feature spec/feature-01-order-search
edit_plan 's/CSV export of the search result/CSV and XLSX export of the search result/'; commit
check_out "G42e spec/<id> PR changing PLAN.md fails"                  1 "change on spec/plan" guard spec/feature-01-order-search
feature spec/feature-01-order-search
echo x > docs/features/PLAN-v2.md; commit
check_out "G42f spec/<id> PR adding a file outside feature folders fails" 1 "may change only feature folders" guard spec/feature-01-order-search
feature feature/feature-01-order-search
echo 'export const b = 2;' > src/b.js; commit code; verify_all
check     "G43 planned feature without dependencies passes"           0 guard feature/feature-01-order-search
check     "G43b trusted base copy agrees"                             0 guard_trusted feature/feature-01-order-search
feature feature/$F2
echo 'export const e = 1;' > src/e.js; commit
check_out "G44 feature PR with an undone dependency fails"            1 "feature-01-order-search" guard feature/$F2
check_out "G44b ... and names the rule"                               1 "not done on origin/develop" guard_trusted feature/$F2
merge_report feature-01-order-search
feature feature/$F2
echo 'export const e = 1;' > src/e.js; commit
check_out "G45 dependency merged with its report: no dependency failure" 1 "!not done on" guard feature/$F2
git checkout -q develop
sed -i.bak 's/^status: ready/status: done/' docs/features/feature-01-order-search/feature-spec.md && rm docs/features/feature-01-order-search/feature-spec.md.bak
git rm -rq docs/features/feature-01-order-search/evidence; commit done && git push -q origin develop 2>/dev/null
feature feature/$F2
echo 'export const e = 1;' > src/e.js; commit
check_out "G45b dependency with status done: no dependency failure"  1 "!not done on" guard feature/$F2
git checkout -q develop
cp -R docs/features/$F2 docs/features/feature-03-unplanned
find docs/features/feature-03-unplanned -type f | while IFS= read -r f; do sed -i.bak "s/$F2/feature-03-unplanned/g" "$f" && rm "$f.bak"; done
commit unplanned && git push -q origin develop 2>/dev/null
feature feature/feature-03-unplanned
echo x > src/u.js; commit
check_out "G46 feature PR for a feature not in the plan fails"        1 "is not in docs/features/PLAN.md" guard feature/feature-03-unplanned

# hook
setup_plan
R=$PWD
feature feature/feature-01-order-search
check "H50 PLAN.md edit blocked on a feature branch"                  2 hook Edit file_path "$R/$PLAN"
check "H51 INTENT.md edit blocked on a feature branch"                2 hook Write file_path "$R/$INTENT"
check "H52 Bash write to PLAN.md blocked"                             2 hook Bash command "echo x >> $PLAN"
check "H53 code edit on a feature without dependencies allowed"       0 hook Edit file_path "$R/src/a.js"
feature feature/$F2
check_out "H54 code edit with an undone plan dependency blocked"      2 "depends on features that are not done" hook Edit file_path "$R/src/a.js"
merge_report feature-01-order-search
feature feature/$F2
check "H55 code edit after the dependency is merged allowed"          0 hook Edit file_path "$R/src/a.js"
feature spec/plan
check "H56 PLAN.md edit allowed on spec/plan"                         0 hook Edit file_path "$R/$PLAN"
check_out "H57 plan copy blocked on spec/plan"                        2 "one plan file" hook Write file_path "$R/docs/features/PLAN.draft.md"
check "H57b feature folder edit blocked on spec/plan"                 2 hook Edit file_path "$R/$SPEC"
feature spec/feature-01-order-search
check_out "H58 PLAN.md edit blocked on spec/<id>"                     2 "change on spec/plan" hook Edit file_path "$R/$PLAN"
check "H58b own spec edit allowed on spec/<id>"                       0 hook Edit file_path "$R/$SPEC"

# new-feature.sh and plan-status.sh with a plan
setup_plan
git checkout -q develop
check_out "N10 slug not in the plan rejected"                         1 "not in docs/features/PLAN.md" fw spec new dark-mode
check     "N11 planned slug takes the plan's number"                  0 fw spec new audit-log
check     "N12 on spec/feature-05-audit-log"                          0 test "$(git branch --show-current)" = spec/feature-05-audit-log
git checkout -q develop
check_out "N13 a number other than the plan's is rejected"            1 "has number 5 in the plan" fw spec new audit-log 7
git branch -qD spec/feature-05-audit-log
status_out=$(fw plan status 2>&1)
check "S01 feature without dependencies and ready spec: implement"    0 grep -qE '^feature-01-order-search +implement$' <<< "$status_out"
check "S02 ready spec with undone dependency: wait"                   0 grep -qE '^feature-02-order-export +wait: feature-01-order-search$' <<< "$status_out"
check "S03 no spec, dependency has a ready spec: write spec"          0 grep -qE '^feature-05-audit-log +write spec$' <<< "$status_out"
merge_report feature-01-order-search
status_out=$(fw plan status 2>&1)
check "S04 merged report: done"                                       0 grep -qE '^feature-01-order-search +done$' <<< "$status_out"
check "S05 dependency done: implement"                                0 grep -qE '^feature-02-order-export +implement$' <<< "$status_out"

# start-plan.sh
setup
git checkout -q develop
printf 'A Twitter-like social app.\nUsers post short messages.\n' > "$T/intent.md"
check "SP01 start-plan creates spec/plan"                             0 fw plan start "$T/intent.md"
check "SP02 on spec/plan"                                             0 test "$(git branch --show-current)" = spec/plan
check "SP03 intent copied verbatim"                                   0 grep -qx 'Users post short messages.' "$INTENT"
check "SP04 intent placeholder removed"                               0 test -z "$(grep '^<the human' "$INTENT")"
check "SP05 plan template written"                                    0 test -f "$PLAN"
check_out "SP06 template plan does not lint"                          1 "lint: PLAN.md has" lint_plan
check_out "SP07 second intent file rejected"                          1 "already exists" fw plan start "$T/intent.md"

# ============================== scenario: twitter-like app ==============================
# One intent for an app with no code yet, the plan the plan skill wrote from it (PLAN.draft.md: the agent's
# draft; PLAN.md: the same file after the human's answers, stack chosen, as merged) and the specs the spec skill wrote for the first
# three features (tests/fixtures/twitter), run through the whole workflow: foundation first, then the
# project verify skill, then the features with e2e ACs. Every new workflow feature adds its steps here.
TW="$PKG/tests/fixtures/twitter"
status_of() { fw plan status 2>&1 | awk -v i="$1" '$1 == i { $1 = ""; sub(/^ +/, ""); print }'; }
# state_is <id> <state>: plan-status shows exactly this state for the feature
state_is() { test "$(status_of "$1")" = "$2"; }
# ready_spec <id>...: a spec PR for the feature merged into develop (fixture spec, status ready)
ready_spec() {
  local id f
  git checkout -q develop
  for id in "$@"; do
    cp -R "$PKG/tests/fixtures/feature-01-order-search" "docs/features/$id"
    find "docs/features/$id" -type f | while IFS= read -r f; do sed -i.bak "s/feature-01-order-search/$id/g" "$f" && rm "$f.bak"; done
  done
  commit "specs $*" && git push -q origin develop 2>/dev/null
}
# spec_pr <slug> <id>: the spec skill's run: spec branch, the fixture spec written into it, committed
spec_pr() {
  fw spec new "$1" >/dev/null 2>&1 && cp -R "$TW/$2/." "docs/features/$2/" && commit "spec $2"
}
# plan_skeleton <file>: the plan without what the human's answers may change (frontmatter, Open questions,
# Stack, Scope values). The draft and the ready fixture must be equal here, so they cannot drift apart.
plan_skeleton() {
  awk 'NR == 1 && /^---$/ { fm = 1; next } fm { if (/^---$/) fm = 0; next }
       /^## / { skip = ($0 == "## Open questions" || $0 == "## Stack"); print; next }
       skip { next } /^- \*\*Scope:\*\*/ { print "- **Scope:**"; next } { print }' "$1"
}
same_skeleton() { cmp -s <(plan_skeleton "$1") <(plan_skeleton "$2"); }
merge_branch() { git checkout -q develop && git merge -q --ff-only "$1" && git push -q origin develop 2>/dev/null; }

setup
# A new project: no code, no feature, no project verify skill yet.
git checkout -q develop && git rm -rq docs/features/feature-01-order-search .claude/skills/verify && commit "empty" && git push -q origin develop 2>/dev/null
R=$PWD
check     "TW01 start-plan with the intent file"                     0 fw plan start "$TW/intent.md"
check     "TW02 intent copied verbatim"                               0 sh -c "sed '1,/^# Intent\$/d' '$INTENT' | sed 1d | cmp -s - '$TW/intent.md'"
cp "$TW/PLAN.draft.md" "$PLAN"
check_out "TW03 the agent's draft plan lints (stack still open)"      0 "draft, 11 features" lint_plan
edit_plan 's/^status: draft .*/status: ready/; s/^owner: .*/owner: product-owner/; s/^approved_at: .*/approved_at: 2026-11-26/'
check_out "TW04 ready with open questions fails"                      1 "a ready plan has open questions" lint_plan
check_out "TW04b ... and with the stack not chosen"                   1 "'## Stack' field 'Runtime' is empty or a placeholder" lint_plan
cp "$TW/PLAN.md" "$PLAN"
check_out "TW05 questions answered, stack chosen: ready plan lints"   0 "ready, 11 features" lint_plan
edit_plan 's/^- \*\*Foundation:\*\* .*/- **Foundation:** feature-02-accounts/'
check_out "TW05b foundation that is not the first feature fails"      1 "must be the first feature" lint_plan
cp "$TW/PLAN.md" "$PLAN"
edit_plan '/^## feature-02-accounts/,/^## feature-03/ s/^- \*\*Depends on:\*\* .*/- **Depends on:** —/'
check_out "TW05c feature that does not build on the foundation fails" 1 "feature-02-accounts has no dependency" lint_plan
cp "$TW/PLAN.md" "$PLAN"
edit_plan 's/^- \*\*Foundation:\*\* .*/- **Foundation:** —/'
check_out "TW05d without a foundation, the foundation feature has no intent row" 1 "feature-01-foundation is not backed" lint_plan
cp "$TW/PLAN.md" "$PLAN"
commit plan
check     "TW05e ready plan differs from the draft only where answers go" 0 same_skeleton "$TW/PLAN.draft.md" "$TW/PLAN.md"
check     "TW06 spec/plan PR passes the guard"                        0 guard spec/plan
merge_branch spec/plan
check     "TW07 foundation: write spec"                               0 state_is feature-01-foundation "write spec"
check     "TW07b accounts waits for the foundation spec"              0 state_is feature-02-accounts "wait spec: feature-01-foundation"
check     "TW08 later features wait for specs"                        0 state_is feature-05-posts "wait spec: feature-02-accounts feature-03-media-upload feature-04-profiles"
check_out "TW09 out-of-scope feature (DM) cannot be specced"          1 "not in docs/features/PLAN.md" fw spec new direct-messages

# Foundation: its ACs are not e2e, so its spec is ready without a project verify skill.
check     "TW10 foundation spec branch with the plan's id"            0 spec_pr foundation feature-01-foundation
check_out "TW10b foundation spec lints without a project verify skill" 0 "OK (ready)" fwbin lint spec feature-01-foundation
check     "TW10c foundation spec PR passes the guard"                 0 guard spec/feature-01-foundation
merge_branch spec/feature-01-foundation
check     "TW10d foundation: implement"                               0 state_is feature-01-foundation implement
# Accounts has e2e ACs: not ready until the project verify skill exists.
check     "TW11 accounts spec branch"                                 0 spec_pr accounts feature-02-accounts
check_out "TW11b accounts spec (e2e) fails without the project verify skill" 1 "e2e scenario but the project has no .claude/skills/verify" fwbin lint spec feature-02-accounts
# The foundation built and verified: featwrk mutate proves each AC's test can fail, the guard checks its results.
feature feature/feature-01-foundation
FD=docs/features/feature-01-foundation
mkdir -p src/server $FD/evidence
printf 'health: 200 ok\ndb down: 503 unreachable\nmigrate: once\nmissing DATABASE_URL: exit 1\ngates: exit 0\n' > src/server/app.js
awk '/^- \*\*Status:\*\*/ { sub(/todo$/, "verified") } /^- \*\*Evidence:\*\*/ { sub(/—$/, "npm test: passed") } { print }' \
  $FD/progress.md > p.tmp && mv p.tmp $FD/progress.md
commit "foundation"
vc=$(git rev-parse HEAD)
: > $FD/evidence/mutations.md
n=0; while IFS= read -r l; do n=$((n + 1))
  printf '## AC-0%d %s\nac: AC-0%d\nfile: src/server/app.js\ntest: grep -qx "%s" src/server/app.js\n<<<\n%s\n===\n%s (broken)\n>>>\n\n' \
    $n "$l" $n "$l" "$l" "$l" >> $FD/evidence/mutations.md
done < src/server/app.js
check     "TW11d featwrk mutate is allowed through the hook"         0 hook Bash command "python3 \"$PKG/scripts/featwrk\" mutate $FD/evidence/mutations.md"
check_out "TW11e every foundation AC has a caught mutant"            0 "5 of 5 mutants caught" fw mutate $FD/evidence/mutations.md
{ printf -- '---\nfeature: feature-01-foundation\ncommit: %s\nverified_at: 2026-11-27\n---\n' "$vc"
  for ac in AC-01 AC-02 AC-03 AC-04 AC-05; do
    printf '\n## %s\n- **Result:** pass\n- **Evidence:** npm test: passed\n- **Mutation:** %s → caught (evidence/mutations.json)\n- **Auditor:** pass — the test follows the steps\n' $ac $ac
  done; } > $FD/evidence/report.md
commit "verify foundation"
check     "TW11f foundation PR with its report and mutation results passes the guard" 0 guard feature/feature-01-foundation
merge_branch feature/feature-01-foundation
check     "TW11c foundation done"                                     0 state_is feature-01-foundation done
# The setup skill's "Project verify skill" step: a workflow PR once the app can start.
git checkout -q develop && git checkout -qb workflow/verify-skill
mkdir -p .claude/skills/verify && cp "$PKG/skills/setup/templates/verify/SKILL.md" .claude/skills/verify/SKILL.md && commit "verify skill"
check     "TW12 project verify skill PR passes the guard"             0 guard workflow/verify-skill
merge_branch workflow/verify-skill
git checkout -q spec/feature-02-accounts && git rebase -q develop
check_out "TW12b accounts spec lints once the verify skill is on base" 0 "OK (ready)" fwbin lint spec feature-02-accounts
check     "TW12c accounts spec PR passes the guard"                   0 guard spec/feature-02-accounts
merge_branch spec/feature-02-accounts
git checkout -q develop
check     "TW13 media-upload spec branch (uses the accounts contract)" 0 spec_pr media-upload feature-03-media-upload
check_out "TW13b media-upload spec lints"                             0 "OK (ready)" fwbin lint spec feature-03-media-upload
check     "TW13c media-upload spec PR passes the guard"               0 guard spec/feature-03-media-upload
merge_branch spec/feature-03-media-upload
ready_spec feature-05-posts
check_out "TW14 posts spec cannot be ready before profiles' contracts" 1 "plan dependency feature-04-profiles has no ready spec" fwbin lint spec feature-05-posts
ready_spec feature-04-profiles
check     "TW14b posts spec lints once its dependencies' specs are ready" 0 fwbin lint spec feature-05-posts
check     "TW15 accounts: implement"                                  0 state_is feature-02-accounts implement
check     "TW15b media-upload waits for accounts"                     0 state_is feature-03-media-upload "wait: feature-02-accounts"
check     "TW15c posts: waits for its dependencies to be done"        0 state_is feature-05-posts "wait: feature-02-accounts feature-03-media-upload feature-04-profiles"
check     "TW15d follows can be specced (parallel with interactions, search)" 0 state_is feature-06-follows "write spec"
check     "TW15e interactions can be specced"                         0 state_is feature-08-interactions "write spec"
check     "TW15f search can be specced"                               0 state_is feature-10-search "write spec"
feature feature/feature-05-posts
check_out "TW16 hook blocks code on posts before its dependencies"    2 "not done on origin/develop: feature-02-accounts feature-03-media-upload feature-04-profiles." hook Edit file_path "$R/src/post.js"
echo x > src/post.js; commit
check_out "TW17 guard rejects the posts PR before its dependencies"   1 "depends on features that are not done" guard feature/feature-05-posts
for f in feature-02-accounts feature-03-media-upload feature-04-profiles; do merge_report $f; done
check     "TW18 dependencies merged: posts: implement"                0 state_is feature-05-posts implement
feature feature/feature-05-posts
check     "TW19 hook allows code on posts"                            0 hook Edit file_path "$R/src/post.js"
check_out "TW20 guard: no dependency failure for posts"               1 "!not done on" guard feature/feature-05-posts
merge_report feature-05-posts
check     "TW21 timeline waits for the follows spec"                  0 state_is feature-07-home-timeline "wait spec: feature-06-follows"
check     "TW22 end-to-end feature waits for its three dependencies"  0 state_is feature-11-end-to-end "wait spec: feature-07-home-timeline feature-09-notifications feature-10-search"

# ============================== install + no-workflow repos ==============================
setup
git checkout -q develop
check "I01 install refuses a non-workflow branch"      1 fw install github
git checkout -qb workflow/upgrade
echo 'FW_UNGATED_PREFIXES=hotfix/ chore/' >> .feature-workflow/config.env
check "I02 re-install succeeds"                        0 fw install azure
check "I03 re-install keeps the project config"        0 grep -qx 'FW_UNGATED_PREFIXES=hotfix/ chore/' .feature-workflow/config.env
check "I04 azure CI file written"                      0 test -f pipelines/feature-workflow.yml
check "I05 vendored engine matches the plugin"         0 cmp -s .feature-workflow/bin/featwrk "$PKG/scripts/featwrk"
check "I06 VERSION recorded"                           0 grep -qx "$(jq -r .version "$PKG/.claude-plugin/plugin.json")" .feature-workflow/VERSION
check_out "I08 featwrk version prints the plugin version" 0 "$(jq -r .version "$PKG/.claude-plugin/plugin.json")" fwbin version
check_out "I09 unknown command fails with a hint"      1 "unknown command" fwbin frobnicate
rm -rf "$T/plain" && git init -q "$T/plain" && cd "$T/plain" && mkdir -p docs/features/x
check "H45 repo without the workflow: hook allows everything" 0 hook Edit file_path "$T/plain/docs/features/x/feature-spec.md"
check "H46 repo without the workflow: Bash allowed"           0 hook Bash command "rm docs/features/x/feature-spec.md"
check_out "L03 lint outside an installed repo fails clearly"  1 "not installed" fw lint spec x
# Without python3 the hook fails closed in a workflow repo and stays out of the way elsewhere.
mkdir -p "$T/nopy" && for b in sh git jq; do ln -sf "$(command -v $b)" "$T/nopy/$b"; done
hook_nopy() { PATH="$T/nopy" hook "$@"; }
check     "H47 no python3, repo without the workflow: allowed"   0 hook_nopy Edit file_path "$T/plain/src/a.js"
cd "$T/w"
check_out "H48 no python3, workflow repo: blocked"               2 "needs python3" hook_nopy Edit file_path "$T/w/src/a.js"

echo "passed: $pass  failed: $failn"
[ "$failn" -eq 0 ] || { printf "$failed\n" >&2; exit 1; }
