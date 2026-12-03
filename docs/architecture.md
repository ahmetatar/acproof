# Architecture

The whole workflow in four steps:

1. A human approves the spec and its tests; `lock.json` locks them.
2. The agent writes the code; `fw verify` runs the tests as approved.
3. A separate evaluator agent decides.
4. A human reviews the PR and merges it.

Before step 1, once per project: setup (gates, `testRoots`, `REFERENCES.md`), the design system for a UI project,
and the plan. Everything below is what runs in between: the `fw` CLI, the plugin's hooks, skills and agents.

## Components

| Kind | Name | Role |
|---|---|---|
| CLI | `fw` (`bin/fw`, `src/commands/*.js`) | everything code can check: order, hashes, test runs, exit codes |
| Hook | `PreToolUse` → `fw hook` | blocks edits to locked files, human-only commands, `fw judge` outside the evaluator |
| Hook | `SessionStart` → `fw hook` | records the session's starting HEAD and time (`.git/fw-session`) |
| Hook | `Stop` → `fw hook` | the loop: sends the agent back while `fw status <id>` exits 1; asks for a `progress.md` entry |
| Skill | `setup`, `design`, `plan` | once per project, before any feature |
| Skill | `spec` | spec and AC tests, before code |
| Skill | `implement` | builds the feature on `feature/<id>` |
| Skill | `verify` | `fw verify`, then the evaluator |
| Agent | `spec-reviewer` | read-only (Read, Grep, Glob): finds vague or untestable ACs before approval |
| Agent | `evaluator` | no edit tools, fresh context: judges each AC, records verdicts with `fw judge` |
| CI | `fw check` | locked files intact, approved roots in history, every approval and changed setting listed |

## Overview

```mermaid
flowchart TD
    subgraph P0["0 · Once per project"]
        S0["setup skill<br/>fw init · gates · testRoots · REFERENCES.md"]
        D0["design skill<br/>fw design init / build / lint"]
        DA(["HUMAN: fw design approve"])
        PL["plan skill<br/>PLAN.md · fw plan · fw next"]
        S0 --> D0 --> DA --> PL
        S0 -. no UI .-> PL
    end

    subgraph P1["1 · Spec and lock"]
        N["fw new &lt;id&gt;<br/>branch feature/&lt;id&gt;<br/>spec.md · tasks.md · progress.md"]
        SP["spec skill<br/>ACs + their tests, before code"]
        L["fw lint &lt;id&gt;"]
        R["spec-reviewer agent<br/>(read-only)"]
        A(["HUMAN: fw approve &lt;id&gt;"])
        RED{"every AC test<br/>fails (red)?"}
        LK[("lock.json<br/>sha256 spec + tests<br/>git object per test root<br/>gates")]
        C1["commit spec + lock.json + test roots"]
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
        E["evaluator agent<br/>reads spec, tests, report<br/>drives the app per REFERENCES.md"]
        J["fw judge &lt;id&gt;<br/>verdicts JSON on stdin"]
        SO(["HUMAN: fw signoff &lt;id&gt; &lt;AC&gt;"])
        E --> J
    end

    subgraph P4["4 · Merge"]
        PR["push branch, open PR"]
        CI["CI: fw check"]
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

    HOOK["PreToolUse hook<br/>blocks locked files, human-only<br/>commands, fw judge outside evaluator"]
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
    F->>F: write lock.json, stage spec + lock + roots
    A->>A: commit what approve staged

    loop until fw status exits 0 or 2
        A->>F: fw start ID, fw gates ID
        A->>A: implement a slice, commit
        A->>Hk: edit a locked file (attempt)
        Hk-->>A: BLOCKED
        A->>F: fw verify ID
        F->>F: swap in approved test roots, run gates + AC tests, swap back
        F-->>A: report.json: failing or unevaluated
        A->>EV: Evaluate ID
        EV->>EV: read spec, tests, report; drive the app
        EV->>Hk: fw judge (agent_type = evaluator)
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
    CI->>F: fw check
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
| Clean tree, report per commit | `fw verify`, `fw judge`, `fw status` | a verdict for code other than the committed code |
| PreToolUse hook | every Edit/Write/Bash | edits to locked files and reports, `fw approve/reopen/signoff`, `fw judge` by the builder, `fw verify` by the evaluator |
| Stop hook | end of every turn on `feature/<id>` | declaring done early |
| Separate evaluator | `agents/evaluator.md` | the builder grading its own work |
| `fw check` | CI | everything above that got past the hook; lists each approval for the PR reviewer |

The hook is a brake, not a wall: it reads commands as text. What makes an approval or a report trustworthy is the
human reviewing the PR.
