---
name: setup
description: 'Set up the feature workflow in a repository: install the fw CLI, run fw init, fill the gates and REFERENCES.md. Use when the user wants to start using the workflow in a project, or when fw says the workflow is not set up. Triggers: "set up the feature workflow", "install feature-workflow", "fw init", "write REFERENCES.md", "how do we run the app".'
---

# Setup

1. Inside Claude Code the plugin puts `fw` on your PATH. The human needs it in their own terminal for `fw approve`, `fw reopen` and `fw signoff`: if `command -v fw` fails there, they run `npm install -g github:ahmetatar/feature-workflow` (Node 20+).
2. `fw init` in the repository root. It creates `.feature-workflow/config.json`, `PLAN.md` and `REFERENCES.md` in the features directory. The base branch is the checked-out one; in a repo with no commits yet, init makes the first commit.
3. Fill `gates` in `config.json` with the project's build, lint and unit test commands, read from its manifests, scripts and CI. No code yet: leave it empty until the foundation feature exists.
4. Fill `REFERENCES.md`: how to build, start (and tell it is ready), drive and stop the app, test accounts and seed data, and what cannot be checked here.
   Read it from the repo; try every command. Ask the human for anything you cannot find. Never invent a command.
   Name the tools the evaluator drives the app with (Playwright, XcodeBuildMCP, Maestro, curl). The `feature-workflow:evaluator` agent uses the session's tools minus the edit tools, so configure their MCP servers for the project (`.mcp.json`).
5. Tell the human to add `fw check` to CI next to the normal test run (CI installs the CLI with `npm install -g github:ahmetatar/feature-workflow`), and to require it.
