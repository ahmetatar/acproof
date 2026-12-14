# Architecture

The whole workflow in four steps:

1. A human approves the spec and its tests; `lock.json` locks them.
2. The agent writes the code; `fw verify` runs the tests as approved.
3. A separate evaluator agent decides.
4. A human reviews the PR and merges it.

Before step 1, once per project: setup (gates, `testRoots`, `REFERENCES.md`, the extensions the product needs: `ui`
for screens, `design` for a design system the human approves), and the plan. Everything below is what runs in
between: the `fw` CLI, the plugin's hooks, skills and agents, and the extensions' additions to them.

## Components

| Kind | Name | Role |
|---|---|---|
| CLI | `fw` (`bin/fw`, `src/commands/*.js`) | everything code can check: order, hashes, test runs, exit codes |
| Hook | `PreToolUse` → `fw hook` | blocks edits to locked files, `config.json` and `.github/workflows/` after an approval, Claude Code settings (beyond permissions) and the plugin, human-only commands, an evaluator started with anything but `Evaluate <id>`, `SendMessage` to it, `fw judge` outside it; before a Bash command, records the guarded files |
| Hook | `PostToolUse` (Write, Edit, MultiEdit) → `fw hook` | after the agent writes PLAN.md, a spec, tasks.md, progress.md or an extension's document (DESIGN.md), shows it what `fw lint` finds, by line and column |
| Hook | `PostToolUse`, `PostToolUseFailure` → `fw hook` | after a Bash command, puts back any guarded file it changed to content fw did not write (settings: all but permissions) |
| Hook | `SubagentStart` → `fw hook` | records an evaluator started the allowed way; only it may run `fw judge` |
| Hook | `SessionStart` → `fw hook` | records the session's starting HEAD and time (`.git/fw-session`) |
| Hook | `UserPromptSubmit` → `fw hook` | records whether the prompt is a human slash command (`.git/fw-prompt`); the Stop hook lets that turn end |
| Hook | `Stop` → `fw hook` | the loop: sends the agent back while `fw status <id>` exits 1; asks for a `progress.md` entry, and for earlier entries the session rewrote back; for the push; then what the extensions' `stop` hooks ask |
| Skill | `setup`, `plan` | once per project, before any feature |
| Extension | `ui`, `design`, `pr`: repositories `fw-<name>`, each a plugin and an npm package (`/plugin install fw-<name>@feature-workflow`, then `fw ext add <name>` with its version) | fw commands, gates, locked files, checks and document kinds a project adds to the core; notes for the skills and agents (`fw notes`); their skills and human slash commands (`fw-ui`: ui skill; `fw-design`: design skill, `/fw-design:design-approve`; `fw-pr`: pr-repair skill) |
| Skill | `spec` | spec and AC tests, before code |
| Skill | `implement` | builds the feature on `feature/<id>` |
| Skill | `verify` | `fw verify`, then the evaluator |
| Agent | `spec-reviewer` | read-only (Read, Grep, Glob): finds vague or untestable ACs before approval |
| Agent | `evaluator` | no edit tools, fresh context: judges each AC, records verdicts with `fw judge`; gets the verdicts a human overruled (`fw overrule`) as examples |
| CI | `fw check [--rerun <types>] [--regression <types> [--shard k/n]]` | locked files intact, approved roots in history, approvals and sign-offs signed (with `allowed_signers`), each feature the branch builds done for its code, the gates, reported tests and every done feature's tests pass here; every approval, evaluator run, changed setting and changed file CI, the gates or the evaluator rely on listed; `--shard k/n` splits the regression over parallel jobs where a stack needs it |

## Overview

```mermaid
flowchart TD
    subgraph P0["0 · Once per project"]
        S0["setup skill<br/>fw init · fw ext add · gates · testRoots · REFERENCES.md"]
        D0["design extension: design skill<br/>fw design init / build / lint"]
        DA(["HUMAN: fw design approve"])
        PL["plan skill<br/>PLAN.md · fw plan · fw next"]
        S0 --> D0 --> DA --> PL
        S0 -. no design system .-> PL
    end

    subgraph P1["1 · Spec and lock"]
        N["fw new &lt;id&gt;<br/>branch feature/&lt;id&gt;<br/>spec.md · tasks.md · progress.md"]
        SP["spec skill<br/>ACs + their tests, before code"]
        L["fw lint &lt;id&gt;"]
        R["spec-reviewer agent<br/>(read-only)"]
        A(["HUMAN: fw approve &lt;id&gt;"])
        RED{"every AC test<br/>fails (red)?"}
        LK[("lock.json<br/>sha256 spec + tests<br/>git object per test root<br/>gates · extensions")]
        C1["fw approve commits spec + lock.json + test roots<br/>(signed, with allowed_signers)"]
        N --> SP --> L --> R --> A --> RED
        RED -- no --> SP
        RED -- yes --> LK --> C1
    end

    subgraph P2["2 · Build and verify"]
        ST["fw start &lt;id&gt;<br/>implement skill"]
        G["fw gates &lt;id&gt;"]
        CODE["code + commit per slice"]
        V["fw verify &lt;id&gt;<br/>gates + AC tests<br/>with approved test roots"]
        RJ[("report.json / report.md<br/>for this commit + this lock")]
        ST --> G --> CODE --> V --> RJ
    end

    subgraph P3["3 · Evaluate"]
        E["evaluator agent<br/>reads spec, tests, report<br/>exercises the product per REFERENCES.md<br/>(+ fw notes evaluator)"]
        J["fw judge &lt;id&gt;<br/>verdicts JSON on stdin"]
        SO(["HUMAN: fw signoff &lt;id&gt; &lt;AC&gt;"])
        E --> J
    end

    subgraph P4["4 · Merge"]
        PR["push branch, open PR"]
        CI["CI: fw check --rerun<br/>signatures, locks, tests again"]
        M(["HUMAN: review + merge"])
        PR --> CI --> M
    end

    PL --> N
    C1 --> ST
    RJ -- unevaluated --> E
    RJ -- failing --> CODE
    J -- fail --> CODE
    J -- needs-human --> SO
    SO --> DONE
    J -- all pass --> DONE{{"fw status &lt;id&gt; exits 0: done"}}
    DONE --> PR

    HOOK["PreToolUse / PostToolUse hooks<br/>block locked files, human-only<br/>commands, fw judge outside evaluator;<br/>put back shell writes fw did not make"]
    STOP["Stop hook<br/>while fw status exits 1:<br/>send the agent back"]
    HOOK -. guards .-> P2
    HOOK -. guards .-> P3
    STOP -. loop .-> P2
```

## One feature, step by step

```mermaid
sequenceDiagram
    autonumber
    actor H as Human
    participant A as Builder agent
    participant Hk as Hooks (fw hook)
    participant F as fw CLI
    participant SR as spec-reviewer
    participant EV as evaluator
    participant CI as CI (fw check)

    Note over A,Hk: SessionStart hook records HEAD and time
    A->>F: fw new ID (switch to feature/ID)
    A->>A: spec skill: spec.md, AC tests
    A->>F: fw lint ID
    A->>SR: review ID
    SR-->>A: problems, fixes
    A-->>H: spec ready, run fw approve
    A->>Hk: fw approve (attempt)
    Hk-->>A: BLOCKED, human only
    H->>F: fw approve ID
    F->>F: run each AC test, must fail
    F->>F: write lock.json, commit spec + lock + roots (signed)

    loop until fw status exits 0 or 2
        A->>F: fw start ID, fw gates ID
        A->>A: implement a slice, commit
        A->>Hk: edit a locked file (attempt)
        Hk-->>A: BLOCKED
        A->>F: fw verify ID
        F->>F: swap in approved test roots, run gates + AC tests, swap back
        F-->>A: report.json: failing or unevaluated
        A->>Hk: start evaluator (prompt "Evaluate ID" only)
        Hk-->>A: allowed; SubagentStart records it
        A->>EV: Evaluate ID
        EV->>EV: read spec, tests, report, Shortcuts; exercise the product
        EV->>Hk: fw judge (recorded evaluator)
        Hk-->>EV: allowed
        EV->>F: fw judge ID (verdicts)
        F-->>A: failing / needs-human / done
        A->>A: progress.md entry, commit
        A->>Hk: end turn (Stop)
        Hk->>F: fw status ID
        alt exit 1 and something changed and under maxIterations
            Hk-->>A: NOT FINISHED, next step
        else exit 0 or 2, or stuck, or cap reached
            Hk-->>A: may stop
        end
    end

    opt needs-human
        H->>F: fw signoff ID AC --note "..."
    end
    A->>A: push, open PR
    CI->>F: fw check --rerun (signatures, locks, tests again)
    H->>H: review PR (approvals listed by fw check), merge
```

## Feature state

Nothing stores the state; `fw status <id>` computes it from the files. Exit 1: the agent moves it on. Exit 2: only a human can.

```mermaid
stateDiagram-v2
    [*] --> no_spec
    no_spec --> draft: fw new + spec skill
    draft --> approved: HUMAN fw approve
    approved --> failing: fw verify, a gate or test fails
    approved --> unevaluated: fw verify, all pass
    failing --> unevaluated: fix, commit, fw verify
    unevaluated --> failing: fw judge, a fail
    unevaluated --> needs_human: fw judge, manual AC or question
    unevaluated --> done: fw judge, all pass
    needs_human --> done: HUMAN fw signoff
    done --> stale: code changed after the verified commit
    stale --> unevaluated: fw verify
    approved --> lock_broken: locked file or gate changed
    lock_broken --> approved: restore (git checkout)
    lock_broken --> draft: HUMAN fw reopen
    done --> [*]

    note right of draft: exit 2 (human)
    note right of needs_human: exit 2 (human)
    note right of done: exit 0
```

## What guards what

| Guard | Where | Stops |
|---|---|---|
| Red check | `fw approve` | a test that passes before the feature exists |
| `lock.json` hashes | `fw status`, `fw verify`, `fw check` | a changed spec or AC test, a removed gate |
| Approved test roots | `fw verify`, `fw gates <id>` | a weakened helper or fixture changing a verdict |
| Done features' AC tests | `fw check --regression` in CI (in `--shard` parts where slow); `fw verify`, `fw gates <id>` with `regression` set: the fast types of the feature's dependencies in `PLAN.md` | a branch that breaks an earlier feature getting merged |
| Clean tree, report per commit | `fw verify`, `fw judge`, `fw status` | a verdict for code other than the committed code |
| PreToolUse hook | every Edit/Write/Bash | edits to locked files, reports and `calibration.json`, `fw approve/reopen/signoff/overrule`, `fw judge` by the builder, `fw verify` by the evaluator |
| PostToolUse hook | every Bash | a shell write to a locked file, lock.json, a report, `config.json` or a CI workflow after an approval, Claude Code settings or the plugin, however the command names it; content it put back is flagged, so a commit carrying it cannot be checked out of HEAD and keeps the feature `lock-broken` |
| Evaluator spawn check | PreToolUse (Agent, SendMessage), SubagentStart | a project agent posing as the evaluator, an evaluator told what to conclude in its prompt (the files the builder writes are claims it checks) |
| Signed approvals | `fw check`, with `allowed_signers` | an approval or sign-off the human did not sign |
| Done for the PR's code | `fw check` in CI | a feature merged unverified, failing, unevaluated, or with a report for other code or a rewritten history |
| `--rerun` | `fw check` in CI | a report claiming tests that fail on the code; failing gates |
| Stop hook | end of every turn on `feature/<id>` | stopping while the feature can be moved on (a stuck agent may stop; the PR still is not done) |
| Separate evaluator | `agents/evaluator.md` | the builder grading its own work |
| `fw check` | CI | changed locked files and other things that got past the hooks; lists each approval and evaluator run for the PR reviewer |

The hooks are a brake, not a wall: they run as the same user as the agent, read `fw` commands as text, and check a
background command only when it starts. What holds regardless runs in CI: signatures, lock hashes and the re-run
tests, and that each feature the branch builds is done for its code. That the evaluator, not a forged report, wrote
the verdicts is the PR reviewer's to confirm; the workflow file that runs `fw check` must be protected on the base
branch, since a PR runs its own.
