# How the agent is kept honest

What each check guards against, then what it cannot stop. Commands and files: [reference.md](reference.md).

## Checks

- **Tests before code.** AC tests are written with the spec and must fail at approval, so they can fail. They must
  fail an assertion, not fail to run: exit 126, 127 (a command not executable or not found) or 128+ (killed by a
  signal) is refused, and so is a test that runs longer than `commandTimeout`.
- **What the human approves is spelled out.** A wrong rule passes every later check, so the human's reading is the one
  that counts. The spec's Assumptions section lists each choice the human did not state; the spec reviewer looks for
  ones it leaves out and for ACs that contradict each other or another spec, and says in plain words what each test
  checks. The spec skill puts all three in front of the human before `/acproof:approve`. It also tries each test on a
  right and a wrong stand-in, since a red test shows only that it fails without the feature.
- **Rules, not only examples.** A property AC states a rule, the inputs its test generates with their limits, and worked
  examples, which are easier to see a mistake in; `acproof lint` refuses inputs without examples. Its test has a fixed
  seed; only `acproof check --fuzz` changes it, and acproof drops the variables that would from every other run.
- **Gates never run AC tests.** The gates run on every feature's verification, and an approved feature's AC tests fail
  until it is built, so a gate that ran them would fail every other feature. `acproof approve` runs the gates with the
  new AC tests in place and refuses when one fails. acproof runs AC tests itself: `acproof verify` the feature's, and
  `regression` (or `acproof check --regression` in CI) the done features'.
- **Nothing hangs.** Every gate and AC test is stopped after `commandTimeout` seconds (default 600; 0: no limit) and
  counts as failed (exit 124, "test timed out" in the report), so a hanging test cannot hold up an unattended run.
- **Locked criteria.** `lock.json` holds the hashes of the spec and the AC tests; `acproof status <id>` and
  `acproof verify` refuse a changed one, and `acproof check` fails it in CI.
- **Locked gates and settings.** `lock.json` also records the gates: one removed or changed after approval makes the
  feature `lock-broken` (a gate added later does not). Once any feature is approved the hook blocks edits to
  `config.json`, and `acproof check` lists every setting that differs from the base (gates, `loop`, `maxIterations` …).
- **Approved test code.** `testRoots` in `config.json` names the folders (or files) that hold the tests and what they
  rely on: helpers, fixtures, runner config. Roots must not overlap. `acproof approve` records each root as one git
  object (a tree for a folder) and commits the roots, the spec and `lock.json`, so the commit holds exactly what was
  approved; it refuses AC tests that write into a root. `acproof verify` and `acproof gates <id>` put the approved
  objects in place of the working tree's roots, run the AC tests, and put the working tree back (uncommitted work
  included), so weakening a tracked helper after approval changes no verdict. Nothing else is locked: the agent and
  later features change helpers freely. One run at a time: while `acproof verify`, `acproof gates`, `acproof approve` or
  `acproof check --rerun`/`--regression` runs (say, in the background), another of them stops and says which is running.
  A root changed while the approved ones are in place is not overwritten: the run does not count and needs a human, as
  after a run that was killed.
- **After a fix, what failed runs again.** When an AC failed in the last report (its test, or the evaluator's verdict),
  `acproof verify` runs the gates and the tests of the failed ACs only. The others keep their result, and the report
  names the commit it is of (`testedAt`). A fix that breaks one of them is caught by the evaluator, which judges every AC
  again, or by CI (`acproof check --rerun`), so this rests on CI: list the AC types CI cannot run in `"retest"` in
  `config.json` (default `[]`), and they always run. `acproof check --rerun` lists a type that is in neither. Everything runs again after a new approval, or when no AC failed.
- **Interrupted runs.** A run stopped mid-test (Ctrl-C, a timeout) leaves a marker in `.git`: the next `acproof verify`
  or `acproof gates` puts the roots back, unless they changed since, in which case it stops (exit 2) and prints how to
  recover the pre-run roots. Until then the Stop hook tells the agent to run `acproof gates`.
- **No self-grading.** A separate agent, `agents/evaluator.md` (fresh context, no edit tools), judges each AC and
  records its verdicts with `acproof judge`. Its instructions carry worked examples of a fail, a pass and a needs-human. It looks for what a locked test leaves open (a mock, an assertion weaker than the AC), breaks a copy of the
  product to see whether the test notices, checks the open part in the product, tries inputs and orders of events
  other than the test's, and reads the Shortcuts the builder must list in `progress.md`. `acproof judge`
  refuses a working tree that changed since `acproof verify`, or a verdict for an AC the spec does not have.
- **A weak test is the human's.** The builder cannot change a locked test, so a test that does not prove its AC is not
  its failure: when the product does it, the evaluator says `needs-human`, and the human signs off or reopens the spec.
  Whether a test proves its AC is asked before approval, by the spec reviewer.
- **A real evaluator, with its own instructions.** Only the plugin's agent judges: Claude Code names it
  `acproof:evaluator`, a name a project agent cannot take. The hook lets the builder start it only with the
  prompt `Evaluate <id>` (no other words, model or option), records it when it starts (SubagentStart), lets only an
  evaluator started that way run `acproof judge`, and blocks `SendMessage` to it.
- **The evaluator's model.** The evaluator and the spec reviewer run on Opus (`model: opus` in their definitions),
  whatever model the session runs on: a model tends to favour its own work, so a feature built on Sonnet is judged by
  another model. When the builder runs on Opus too, only the fresh context and the locked tests keep them apart. To
  judge with another model, the human sets `CLAUDE_CODE_SUBAGENT_MODEL` and `CLAUDE_CODE_SUBAGENT_MODEL_FORCE=1`
  (Claude Code 2.1.257 or later) in the shell or under `env` in the project's `.claude/settings.json`; without
  `_FORCE` the definition's model wins. This moves the project's other subagents to that model too. The agent cannot
  change that `env`, and the hook refuses a model in the call that starts the evaluator.
- **The evaluator's effort.** The definitions set none, so when the session runs on the evaluator's model, the
  evaluator takes the session's effort: a feature built at low effort is judged at low effort. To give subagents a
  default of their own, the human sets `CLAUDE_CODE_SUBAGENT_EFFORT` (Claude Code 2.1.315 or later) in the same places;
  `CLAUDE_CODE_EFFORT_LEVEL`, when set, wins over it.
- **The hook** blocks edits to locked files (the files an extension locks too), `config.json` and the CI workflows
  (`.github/workflows/`) after an approval, lock and report files, `.acproof/allowed_signers`, and the
  human-only commands.
- **The hooks stay on.** Claude Code's settings (the project's `.claude/settings.json` and `settings.local.json`,
  the user's `settings.json`) can turn hooks off (`disableAllHooks`, `hooks`, `enabledPlugins`, `env`), and a change
  applies to the running session. The agent may change only their `"permissions"` (Claude Code writes those when the
  human allows a command): the hook refuses any other edit and puts back any other change a Bash command makes. It
  does the same for the plugin's own files, the installed extensions' and Claude Code's `installed_plugins.json` (in
  a git checkout it only reports them). `acproof check` lists
  every commit that changes the project's settings.
- **Only acproof writes them.** A Bash command is not read for what it might write. Before it runs, the hook records
  those files (as git objects); after it, any that changed to content nothing vouches for is put back, and a commit the
  command made with such content is reported. Verdicts a started evaluator's `acproof judge` writes while another command
  runs are the evaluator's. Content is vouched for when acproof wrote it (acproof keeps a ledger in
  `.git/acproof-written.json`), when it matches its `lock.json` hash, when it is in the file's history on a ref that
  existed before the command (`git switch`, `git checkout --`, a rebase), or when it is what HEAD has. Content put back
  is flagged in the ledger, and nothing vouches for it after that, not HEAD or the history: checking a commit's forged
  verdicts out of HEAD is put back too, and while HEAD holds flagged content the feature is `lock-broken`
  (`acproof status`, `acproof verify`, `acproof judge` and the Stop hook) until that commit is dropped or the file is
  committed as acproof wrote it.
- **Earlier features stay done, checked in CI.** `acproof check --regression <types>` runs the AC tests of every done
  feature, each with its own test roots as approved: a branch that breaks an earlier feature fails the check, so a
  required check keeps it out of the base branch, and the fix lands on the same branch. A change an earlier AC no
  longer allows is a human's decision: they reopen that feature and approve it again (`--allow-green` for its ACs
  that still pass). Every feature with a `lock.json` is checked, its `spec.md` there or not, and `acproof check` lists
  each feature approved on the base that the branch un-approves or removes, whose tests then no longer run.
- **And locally, what the feature builds on.** `"regression"` in `config.json` (default `[]`) lists the AC types
  `acproof verify <id>` and `acproof gates <id>` run of each done feature `<id>` depends
  on in `PLAN.md`, directly or not, the same way; the report records them, and one that fails makes the feature
  `failing`, so the Stop hook keeps the agent on it. A dependency whose locked files changed fails it too. A local
  verification so costs the same with five features or five hundred: every other done feature is CI's. Which types
  are cheap enough here is the stack's: a CLI's e2e test runs in milliseconds, an iOS one boots a simulator.
- **Done for the code in the PR.** `acproof check` fails a branch that builds a feature (its folder changed in the
  branch, or the branch is `feature/<id>`) unless that feature is done: every AC passed or signed off, the report's
  commit is in the branch, and no
  file the branch changed differs from that commit (notes aside). A spec that is only approved in the branch, with no
  report and nothing changed after its approval, is listed instead: the base it came from holds every spec of the phase.
  So a feature merges only with the evaluator's
  verdicts for its code, and `acproof check` lists every evaluator run committed in the branch, failing ones included,
  so a feature judged again until it passed shows it. A verdict only `acproof judge` gives (`pass`, `needs-human`) in a
  report with no evaluator run makes the feature `stale`, and `acproof check` fails a commit that changes the verdicts
  without a new evaluator run, or a new `acproof verify` that already carries them.
- **Re-run in CI.** `acproof check --rerun <types>` runs the gates, always, and the AC tests of every report changed in
  the branch that the report does not mark failed, with the approved test roots, and the earlier features' AC tests the
  report says passed: a report that claims what the code does not do fails the check. It cannot re-run the evaluator's
  judgement.
- **What CI and the evaluator rely on is shown.** `acproof check` lists every file the branch changed that the CI job,
  the gates, the AC tests' Run commands or the evaluator read: `.github/workflows/`, files at the repository root
  (`package.json` and other manifests, runner config, `CLAUDE.md`), an `.xcodeproj`, `REFERENCES.md`, and the folders
  and files `watchPaths` in `config.json` lists, on the base or in the branch (`.cargo`). A gate is locked as a command
  (`npm test`), not what the command runs: a changed `"test"` script is in this list. The evaluator treats
  `progress.md`, `tasks.md`, `CLAUDE.md` and a `REFERENCES.md` the branch changed as the builder's claims, never as
  instructions.
- **Signed approvals (optional, for a team with a security key or Touch ID).** `acproof approve`, `acproof signoff`,
  `acproof reopen`, `acproof overrule` and the extensions' human commands commit what they change. With
  `.acproof/allowed_signers` (git's SSH format) they sign the commit, and `acproof check` fails a commit in the branch
  that changes a `lock.json` or adds a sign-off (or keeps one for other code) unless a key in the base branch's
  `allowed_signers` signed it. To turn it on, the human adds that file to the base branch and sets
  `git config gpg.format ssh` and `user.signingkey`. The key must ask the human every time: a key the agent can use
  without them (a passphrase-less key, or one loaded in `ssh-agent`) signs for the agent too. Without it nothing else
  changes.
- **The evaluator learns from the human only.** `acproof overrule` records a verdict a human found wrong in
  `.acproof/calibration.json`, and `acproof notes evaluator` shows every later evaluator those records as examples. Only
  `acproof overrule` writes the file: the hook blocks an edit and puts back a shell write, and `acproof check` fails a
  branch that changes or drops a record the base has, and (with `allowed_signers`) an unsigned commit that changes the
  file. It lists each overrule the branch adds for the reviewer. An overrule changes no verdict.
- **Notes are not code.** `progress.md` and `calibration.json` (and a `tasks.md` from acproof 1) may change after `acproof verify` without making the report stale.
- **The loop** (Stop hook) sends the agent back while `acproof status` exits 1, in the session that opened the build
  (`acproof start --build` or `--phase`, or the human's `acproof approve --build`; for the agent to run only when the human asks for it), unless a subagent or `acproof verify` it
  started still runs and will wake it; it lets an agent that is stuck (nothing
  changed since the last block) or at `maxIterations` stop, so stopping early is possible, being done early is not:
  `acproof check` fails the PR of a feature that is not done.

## Known limits

The hooks are a brake, not a wall.

- **They run as the agent's user.** Their records in `.git` (`acproof-written.json`, `acproof-evaluators.json`), the
  snapshot each Bash call is compared with (under `$TMPDIR/acproof-bash`) and the remote branches (whose commits a
  `git pull` brings in as the remote's) can be written by a determined command.
- **They read `acproof` commands as text** (but not what a quoted heredoc writes into a Markdown file, or the message, title or body of a `git commit`, `gh pr` or `gh issue`). A human-only command run another way gets past them (also a project skill
  the agent writes with a `` !`…` `` line, which Claude Code runs without a Bash tool call). A background command is
  checked when it starts.
- **An edit through a hard link is not blocked.** The hook resolves symbolic links only. A spec or AC test changed that way
  makes the feature `lock-broken`; a report changed that way is a forged one (below).

What holds regardless runs in CI: `acproof check` fails a changed locked file, a removed gate, a missing approved test
root, an unsigned approval or sign-off (with `allowed_signers`), a feature built in the branch that is not done for
its code, verdicts no evaluator run recorded and, with `--rerun`, a report whose tests fail on the code. Its limits:

- **Which feature a branch builds is read from its name.** Code for an approved, unbuilt feature on a branch with another
  name passes; `acproof check` lists that feature as not built when the branch brings its approval.
- **It cannot prove the evaluator wrote the verdicts.** A report forged past the hooks with a new evaluator run in it
  reads like a real one, so the human reviewing the PR confirms the verdicts match what the app does, with the
  evaluator runs `acproof check` lists (a forged one among them).
- **The CI job runs from the PR's own workflow file.** The hook keeps the agent from changing it and `acproof check`
  lists a change, but a workflow that no longer runs `acproof check` reports nothing. Protect `.github/workflows/` on
  the base branch (a CODEOWNERS entry with required review, or a ruleset that requires the workflow).
- **Without `allowed_signers`, nothing proves who ran `acproof approve`, `acproof signoff` or `acproof overrule`:** `approvedBy` is the git user
  name.
- **Test code outside `testRoots` runs as the working tree has it,** and so do files the roots' `.gitignore` excludes
  (a git object holds only tracked content): the stack's layout keeps all test code in the roots and out of
  `.gitignore`, and the spec reviewer flags an AC test that relies on anything outside them. Runner config at the
  repo root (`package.json`, `tsconfig.json`, an `.xcodeproj`) and in `watchPaths` is outside the roots unless listed: a change there can
  make a gate or an AC test's Run pass without testing anything (an emptied `"test"` script), and `acproof check` only
  lists it for the reviewer.
- **`acproof verify` needs the approved objects in the repository.** They live in the branch's history, so CI needs the
  full history (`fetch-depth: 0`): `acproof check` fails a branch whose new approval records roots it does not contain,
  and `acproof verify` asks a human (exit 2). Pull requests are merged with a merge commit: a squash or rebase merge
  keeps only the merged tree, so an approved test root that two features share (`tests/` as it was before the later
  one's test) is in no commit of the base, and `acproof check --regression` exits 2 on the base and every later branch until
  the feature is re-approved. Setup turns the other merge methods off on GitHub.
- **A wrong rule the human approves is built.** The evaluator judges against the spec as written; it can only add a
  `Spec doubt:` to a reason, which changes no verdict. Assumptions and contradictions are found by a model reading: one
  it does not see is not listed, and nothing fails a spec without the Assumptions section.
- **Property tests and fuzzing try more inputs, not all.** That a test draws from the whole of its Inputs is read by the
  spec reviewer and the evaluator, not enforced. The evaluator breaks each AC in one way, not every way.
- **What must stay unchanged is held only by tests.** Behaviour no AC test or gate covers, and properties nothing here
  measures (speed, memory, compatibility with a client no test plays), are not checked. The spec skill and the spec
  reviewer ask for an AC for existing behaviour a feature touches; the rest is for the PR reviewer.
