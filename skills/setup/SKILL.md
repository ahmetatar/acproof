---
name: setup
description: 'Set up the feature workflow in a repository: install the fw CLI, run fw init, build the project skeleton when there is no code yet, fill the gates and REFERENCES.md. Use when the user wants to start using the workflow or start a new project, or when fw says the workflow is not set up. Triggers: "set up the feature workflow", "init feature workflow", "new project", "fw init", "write REFERENCES.md", "how do we run the app".'
---

# Setup

Setup is done when every gate passes and every command in `REFERENCES.md` works. In a project without code, setup builds that base itself; features start on top of it.

1. Inside Claude Code the plugin puts `fw` on your PATH. The human needs it in their own terminal for `fw approve`, `fw reopen` and `fw signoff`: if `command -v fw` fails there, they run `npm install -g github:ahmetatar/feature-workflow` (Node 20+).
2. `fw init` in the repository root. It creates `.feature-workflow/config.json`, `PLAN.md` and `REFERENCES.md` in the features directory. The base branch is the checked-out one; in a repo with no commits yet, init makes the first commit.
3. No app code yet: decide the stack with the human, one question at a time, each built on the answers so far.
   - First: what the app is and where it runs (web, API, CLI, iOS, Android, both mobile platforms).
   - Then ask only the choices still open, offering only options that fit every earlier answer, your recommended one first. What an answer settles is not a question: iOS means Swift, SwiftUI, Xcode and XCTest; the package manager follows the language.
   - Before building, show the full stack in one line and use it only once the human confirms it.
   Then build the skeleton: the manifest, lint, a unit test runner, the data store, a start command with a ready signal (health endpoint or log line), a stop command, and the tool the evaluator drives the app with, each with one passing smoke test. No product behaviour: that is the features' work.
   Lay it out the way the framework's own docs do: start from its official scaffolder or template where one exists, and do not invent a layout. Write the layout (where app code, tests, config and assets go, how a new module is added) as a short section of the project's `CLAUDE.md`, so every feature follows it.
4. Fill `gates` in `config.json` with the build, lint and unit test commands, read from the manifests, scripts and CI.
5. Fill `REFERENCES.md`: how to build, start (and tell it is ready), drive and stop the app, test accounts and seed data, and what cannot be checked here. Ask the human for anything you cannot find. Never invent a command.
   Name the tools the evaluator drives the app with (Playwright, XcodeBuildMCP, Maestro, curl). The `feature-workflow:evaluator` agent uses the session's tools minus the edit tools, so configure their MCP servers for the project (`.mcp.json`).
6. Run every gate and every `REFERENCES.md` command from a clean checkout; fix until all work. Commit the setup on the base branch.
7. Tell the human to add `fw check` to CI next to the normal test run (CI installs the CLI with `npm install -g github:ahmetatar/feature-workflow`), and to require it.
