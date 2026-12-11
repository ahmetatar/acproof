---
name: setup
description: 'Set up the feature workflow in a repository: install the fw CLI, run fw init, build the project skeleton when there is no code yet, fill the gates and REFERENCES.md. Use when the user wants to start using the workflow or start a new project, or when fw says the workflow is not set up. Triggers: "set up the feature workflow", "init feature workflow", "new project", "fw init", "write REFERENCES.md", "how do we run the app".'
---

# Setup

Setup is done when every gate passes and every command in `REFERENCES.md` works. In a project without code, setup builds that base itself; features start on top of it.

1. Inside Claude Code the plugin puts `fw` on your PATH, and the human's commands are the plugin's slash commands (`/feature-workflow:approve <id>` …). Only to run `fw` outside Claude Code does the human install it: `npm install -g github:ahmetatar/feature-workflow` (Node 20+).
2. `fw init` in the repository root. It creates `.feature-workflow/config.json`, `PLAN.md` and `REFERENCES.md` in the features directory. The base branch is the checked-out one; in a repo with no commits yet, init makes the first commit.
3. No app code yet: decide the stack with the human, one question at a time, each built on the answers so far.
   - First: what the app is and where it runs (web, API, CLI, iOS, Android, both mobile platforms).
   - A stack contract in `stacks/` (next to this file) that fits the answer is binding: its tools, layout, gates and `REFERENCES.md` entries are settled; ask only its Ask list. Contracts: `ios.md` (iOS app), `node-api.md` (Node HTTP API).
   - No contract fits: say so, then ask only the choices still open, offering only options that fit every earlier answer, your recommended one first. Create the project with the platform's official template or scaffolder and keep its layout.
   - Before building, show the full stack in one line and use it only once the human confirms it.
   Then build the skeleton: the project, lint, the test targets with one passing smoke test each, and the data store the human chose. No product behaviour: that is the features' work. Use the platform's native commands as they are: no wrapper scripts, no custom build paths, no app code that only serves tooling.
   Write the layout (where app code, tests, config and assets go, how a new module is added) as a short section of the project's `CLAUDE.md`, so every feature follows it.
4. Fill `gates` in `config.json` with the build, lint and unit test commands, read from the manifests, scripts and CI. Fill `testRoots` with the folders (or files) that hold all test code: tests, helpers, fixtures, runner config. Never app code: `fw verify` swaps the roots for their approved version. Leave `regression` at `[]` (CI runs the done features' AC tests); with the human, set it to the fast types (`["unit", "integration"]`) to catch a broken earlier feature before the PR.
5. Fill `REFERENCES.md`: how to build, start (and tell it is ready), drive and stop the app, as native commands or the evaluator's tool calls (a tool call is a valid Start), test accounts and seed data, and what cannot be checked here. Ask the human for anything you cannot find. Never invent a command.
   Name the tools the evaluator drives the app with (`xcodebuild` and `simctl`, Playwright, curl). The `feature-workflow:evaluator` agent uses the session's tools minus the edit tools; a tool that is an MCP server goes in the project's `.mcp.json`, and only when the stack contract or the human asks for it.
6. From a clean checkout, `fw gates` and every `REFERENCES.md` command; fix until all work. Commit the setup on the base branch.
   A project with a UI gets its design system now, on the base branch, before any feature: the design skill. Setup is done when the human has typed `/feature-workflow:design-approve`.
7. `fw init` wrote `.github/workflows/ci.fw.yml` (kept as it was if it existed). Fill its TODO with the install steps the gates and AC tests need, as the project's CI or manifests do, and set `--rerun` and `--regression` to the AC types CI can run (`all`, or e.g. `integration,unit` when CI cannot drive the app): `--regression` runs every done feature's AC tests, so a branch that breaks one cannot merge. A project with CI of its own may move those steps there instead; keep the full git history (`fetch-depth: 0`). Once a feature is approved, only the human changes `.github/workflows/`. Tell the human to make the check required and to protect `.github/workflows/` on the base branch (CODEOWNERS with required review, or a ruleset that requires the workflow): a pull request runs its own copy of the workflow.
