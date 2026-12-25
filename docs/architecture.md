# Architecture

The whole workflow in four steps:

1. A human approves the spec and its tests; `lock.json` locks them.
2. The agent writes the code; `acproof verify` runs the tests as approved.
3. A separate evaluator agent decides.
4. A human reviews the PR and merges it.

Before step 1, once per project: setup (gates, `testRoots`, `REFERENCES.md`, the extensions the product needs: `ui`
for screens, `design` for a design system the human approves), and the plan. Everything below is what runs in
between: the `acproof` CLI, the plugin's hooks, skills and agents, and the extensions' additions to them.

## Components

| Kind | Name | Role |
|---|---|---|
| CLI | `acproof` (`bin/acproof`, `src/commands/*.js`) | everything code can check: order, hashes, test runs, exit codes |
| Hook | `PreToolUse` → `acproof hook` | blocks edits to locked files, `config.json` and `.github/workflows/` after an approval, Claude Code settings (beyond permissions) and the plugin, human-only commands, an evaluator started with anything but `Evaluate <id>`, `SendMessage` to it, `acproof judge` outside it; before a Bash command, records the guarded files |
| Hook | `PostToolUse` (Write, Edit, MultiEdit) → `acproof hook` | after the agent writes PLAN.md, a spec, tasks.md, progress.md or an extension's document (DESIGN.md), shows it what `acproof lint` finds, by line and column |
| Hook | `PostToolUse`, `PostToolUseFailure` → `acproof hook` | after a Bash command, puts back any guarded file it changed to content acproof did not write (settings: all but permissions) |
| Hook | `SubagentStart` → `acproof hook` | records an evaluator started the allowed way; only it may run `acproof judge` |
| Hook | `SessionStart` → `acproof hook` | records the session's starting HEAD and time (`.git/acproof-session`) |
| Hook | `UserPromptSubmit` → `acproof hook` | records whether the prompt is a human slash command (`.git/acproof-prompt`); the Stop hook lets that turn end; and that the loop is working (`.git/acproof-loop`) |
| Hook | `Stop` → `acproof hook` | the loop: asks nothing while a subagent or a background `acproof verify` still runs; else, in the session that builds the feature (`.git/acproof-builds`), sends the agent back while `acproof status <id>` exits 1; asks for a `progress.md` entry, and for earlier entries the session rewrote back; for the push; then what the extensions' `stop` hooks ask; records whether the loop is working, waiting or stopped, and why (`.git/acproof-loop`, for display only: acproof never reads it) |
| Skill | `setup`, `plan` | once per project, before any feature |
| Extension | `ui`, `design`, `pr`: repositories `acproof-<name>`, each a plugin and an npm package `@acproof/<name>` (`/plugin install acproof-<name>@acproof`, then `acproof ext add <name>` with its version) | acproof commands, gates, locked files, checks and document kinds a project adds to the core; notes for the skills and agents (`acproof notes`); their skills and human slash commands (`acproof-ui`: ui skill; `acproof-design`: design skill, `/acproof-design:design-approve`; `acproof-pr`: pr-repair skill) |
| Skill | `spec` | spec and AC tests, before code |
| Skill | `implement` | builds the feature on `feature/<id>` |
| Skill | `verify` | `acproof verify`, then the evaluator |
| Agent | `spec-reviewer` | read-only (Read, Grep, Glob): finds vague or untestable ACs, tests that do not prove their AC and tests that can never pass, before approval; says which block it |
| Agent | `evaluator` | no edit tools, fresh context: judges each AC, records verdicts with `acproof judge`; gets the verdicts a human overruled (`acproof overrule`) as examples |
| CI | `acproof check [--rerun <types>] [--regression <types> [--shard k/n]]` | locked files intact, approved roots in history, approvals and sign-offs signed (with `allowed_signers`), each feature the branch builds done for its code, the gates, reported tests and every done feature's tests pass here; every approval, evaluator run, changed setting and changed file CI, the gates or the evaluator rely on listed; `--shard k/n` splits the regression over parallel jobs where a stack needs it |

## Overview

```mermaid
flowchart TD
    subgraph P0["0 · Once per project"]
        S0["setup skill<br/>acproof init · acproof ext add · gates · testRoots · REFERENCES.md"]
        D0["design extension: design skill<br/>acproof design init / build / lint"]
        DA(["HUMAN: acproof design approve"])
        PL["plan skill<br/>PLAN.md · acproof plan · acproof next"]
        S0 --> D0 --> DA --> PL
        S0 -. no design system .-> PL
    end

    subgraph P1["1 · Spec and lock"]
        N["acproof new &lt;id&gt;<br/>on the base branch<br/>spec.md · tasks.md · progress.md"]
        SP["spec skill<br/>ACs + their tests, before code"]
        L["acproof lint &lt;id&gt;"]
        R["spec-reviewer agent<br/>(read-only)"]
        A(["HUMAN: acproof approve &lt;id&gt;"])
        RED{"every AC test<br/>fails (red)?"}
        LK[("lock.json<br/>sha256 spec + tests<br/>git object per test root<br/>gates · extensions")]
        C1["acproof approve commits spec + lock.json + test roots<br/>(signed, with allowed_signers)"]
        N --> SP --> L --> R --> A --> RED
        RED -- no --> SP
        RED -- yes --> LK --> C1
    end

    subgraph P2["2 · Build and verify"]
        ST["acproof start &lt;id&gt; --build<br/>branch feature/&lt;id&gt;<br/>implement skill"]
        G["acproof gates &lt;id&gt;"]
        CODE["code + commit per slice"]
        V["acproof verify &lt;id&gt;<br/>gates + AC tests<br/>with approved test roots"]
        RJ[("report.json / report.md<br/>for this commit + this lock")]
        ST --> G --> CODE --> V --> RJ
    end

    subgraph P3["3 · Evaluate"]
        E["evaluator agent<br/>reads spec, tests, report<br/>exercises the product per REFERENCES.md<br/>(+ acproof notes evaluator)"]
        J["acproof judge &lt;id&gt;<br/>verdicts JSON on stdin"]
        SO(["HUMAN: acproof signoff &lt;id&gt; &lt;AC&gt;"])
        E --> J
    end

    subgraph P4["4 · Merge"]
        PR["push branch, open PR"]
        CI["CI: acproof check --rerun<br/>signatures, locks, tests again"]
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
    J -- all pass --> DONE{{"acproof status &lt;id&gt; exits 0: done"}}
    DONE --> PR

    HOOK["PreToolUse / PostToolUse hooks<br/>block locked files, human-only<br/>commands, acproof judge outside evaluator;<br/>put back shell writes acproof did not make"]
    STOP["Stop hook<br/>while acproof status exits 1:<br/>send the agent back"]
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
    participant Hk as Hooks (acproof hook)
    participant F as acproof CLI
    participant SR as spec-reviewer
    participant EV as evaluator
    participant CI as CI (acproof check)

    Note over A,Hk: SessionStart hook records HEAD and time
    A->>F: acproof new ID (on the base branch)
    A->>A: spec skill: spec.md, AC tests
    A->>F: acproof lint ID
    A->>SR: review ID
    SR-->>A: problems, fixes
    A-->>H: spec ready, run acproof approve
    A->>Hk: acproof approve (attempt)
    Hk-->>A: BLOCKED, human only
    H->>F: acproof approve ID
    F->>F: run each AC test, must fail
    F->>F: write lock.json, commit spec + lock + roots (signed)

    loop until acproof status exits 0 or 2
        A->>F: acproof start ID --build, acproof gates ID
        A->>A: implement a slice, commit
        A->>Hk: edit a locked file (attempt)
        Hk-->>A: BLOCKED
        A->>F: acproof verify ID
        F->>F: swap in approved test roots, run gates + AC tests, swap back
        F-->>A: report.json: failing or unevaluated
        A->>Hk: start evaluator (prompt "Evaluate ID" only)
        Hk-->>A: allowed; SubagentStart records it
        A->>EV: Evaluate ID
        EV->>EV: read spec, tests, report, Shortcuts; exercise the product
        EV->>Hk: acproof judge (recorded evaluator)
        Hk-->>EV: allowed
        EV->>F: acproof judge ID (verdicts)
        F-->>A: failing / needs-human / done
        A->>A: progress.md entry, commit
        A->>Hk: end turn (Stop)
        Hk->>F: acproof status ID
        alt exit 1 and something changed and under maxIterations
            Hk-->>A: NOT FINISHED, next step
        else exit 0 or 2, or stuck, or cap reached
            Hk-->>A: may stop
        end
    end

    opt needs-human
        H->>F: acproof signoff ID AC --note "..."
    end
    A->>A: push, open PR
    CI->>F: acproof check --rerun (signatures, locks, tests again)
    H->>H: review PR (approvals listed by acproof check), merge
```

## Feature state

Nothing stores the state; `acproof status <id>` computes it from the files. Exit 1: the agent moves it on. Exit 2: only a human can.

```mermaid
stateDiagram-v2
    [*] --> no_spec
    no_spec --> draft: acproof new + spec skill
    draft --> approved: HUMAN acproof approve
    approved --> failing: acproof verify, a gate or test fails
    approved --> unevaluated: acproof verify, all pass
    failing --> unevaluated: fix, commit, acproof verify
    unevaluated --> failing: acproof judge, a fail
    unevaluated --> needs_human: acproof judge, manual AC, question or weak test
    unevaluated --> done: acproof judge, all pass
    needs_human --> done: HUMAN acproof signoff
    needs_human --> draft: HUMAN acproof reopen (fix the test)
    done --> stale: code changed after the verified commit
    stale --> unevaluated: acproof verify
    approved --> lock_broken: locked file or gate changed
    lock_broken --> approved: restore (git checkout)
    lock_broken --> draft: HUMAN acproof reopen
    done --> [*]

    note right of draft: exit 2 (human)
    note right of needs_human: exit 2 (human)
    note right of done: exit 0
```

## What guards what

| Guard | Where | Stops |
|---|---|---|
| Red check | `acproof approve` | a test that passes before the feature exists |
| `lock.json` hashes | `acproof status`, `acproof verify`, `acproof check` | a changed spec or AC test, a removed gate |
| Approved test roots | `acproof verify`, `acproof gates <id>` | a weakened helper or fixture changing a verdict |
| Done features' AC tests | `acproof check --regression` in CI (in `--shard` parts where slow); `acproof verify`, `acproof gates <id>` with `regression` set: the fast types of the feature's dependencies in `PLAN.md` | a branch that breaks an earlier feature getting merged |
| Clean tree, report per commit | `acproof verify`, `acproof judge`, `acproof status` | a verdict for code other than the committed code |
| PreToolUse hook | every Edit/Write/Bash | edits to locked files, reports and `calibration.json`, `acproof approve/reopen/signoff/overrule`, `acproof judge` by the builder, `acproof verify` by the evaluator |
| PostToolUse hook | every Bash | a shell write to a locked file, lock.json, a report, `config.json` or a CI workflow after an approval, Claude Code settings or the plugin, however the command names it; content it put back is flagged, so a commit carrying it cannot be checked out of HEAD and keeps the feature `lock-broken` |
| Evaluator spawn check | PreToolUse (Agent, SendMessage), SubagentStart | a project agent posing as the evaluator, an evaluator told what to conclude in its prompt (the files the builder writes are claims it checks) |
| Signed approvals | `acproof check`, with `allowed_signers` | an approval or sign-off the human did not sign |
| Done for the PR's code | `acproof check` in CI | a feature merged unverified, failing, unevaluated, or with a report for other code or a rewritten history |
| `--rerun` | `acproof check` in CI | a report claiming tests that fail on the code; failing gates |
| Stop hook | end of every turn on `feature/<id>` in the session that builds it (`acproof start --build` or `--phase`) | stopping while the feature can be moved on (a stuck agent may stop; the PR still is not done) |
| Separate evaluator | `agents/evaluator.md` | the builder grading its own work |
| `acproof check` | CI | changed locked files and other things that got past the hooks; lists each approval and evaluator run for the PR reviewer |

The hooks are a brake, not a wall: they run as the same user as the agent, read `acproof` commands as text, and check a
background command only when it starts. What holds regardless runs in CI: signatures, lock hashes and the re-run
tests, and that each feature the branch builds is done for its code. That the evaluator, not a forged report, wrote
the verdicts is the PR reviewer's to confirm; the workflow file that runs `acproof check` must be protected on the base
branch, since a PR runs its own.
