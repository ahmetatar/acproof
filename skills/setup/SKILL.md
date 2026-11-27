---
name: setup
description: 'Install or upgrade the spec-first feature workflow in the current repo (config, vendored PR guard, CI check), and write the project''s verify skill (how to start, drive and stop the app for e2e scenarios). Use when the user asks to set up, install or upgrade the feature workflow, or when an e2e spec needs the project verify skill. Triggers: "set up feature workflow", "install the workflow", "upgrade feature workflow", "add the PR guard", "project verify skill", "foundation is done".'
---

# Feature workflow setup

## Steps

1. Ask which CI the repo uses: GitHub Actions, Azure Pipelines, or none. Ask for the base branch (e.g. `develop`, `main`).
2. Create a workflow branch from the base branch: `git switch -c workflow/install-feature-workflow <base>`.
3. Run `python3 "${CLAUDE_SKILL_DIR}/../../scripts/featwrk" install <github|azure|none>`. Re-running upgrades `bin/featwrk` and the CI file and keeps `config.env`.
4. Set `.feature-workflow/config.env` with the user: base branch, ungated prefixes, the test patterns for the repo's languages
   and test frameworks, and the test runner's own config files (e.g. `jest.config.js`, `playwright.config.ts`, `pytest.ini`) in `FW_WORKFLOW_PATHS`.
5. Show the user the required-reviewer paths the script printed and the branch protection to set:
   - GitHub: required status check `guard`, "Require branches to be up to date", "Require review from Code Owners" with those paths in `.github/CODEOWNERS`.
   - Azure: build validation with `pipelines/feature-workflow.yml` (required, expires when the base branch updates) and automatically included reviewers for those paths.
6. Commit and open the PR `workflow/install-feature-workflow` → base.

## Project verify skill

An e2e scenario needs `.claude/skills/verify/SKILL.md`: how to start, drive and stop the app. Write it once the app can
start: in a new project after the plan's foundation feature is done, otherwise any time.

1. `git switch -c workflow/verify-skill <base>`.
2. Copy `${CLAUDE_SKILL_DIR}/templates/verify/SKILL.md` to `.claude/skills/verify/SKILL.md` and fill every field from the
   repo: package scripts, compose files, README, the foundation spec. Never invent a command.
3. Run Prepare, Start, Ready when, Stop and Clean up once and fix the file until they work. A step you cannot make work: ask the human.
4. Add the test runners' config files the foundation created (e.g. `vitest.config.ts`, `playwright.config.ts`) to
   `FW_WORKFLOW_PATHS` in `config.env`, so a feature PR cannot silently exclude tests.
5. Commit and open the PR `workflow/verify-skill` → base.

## Rules

- The workflow needs `python3` (3.9 or newer) on every developer machine and on the CI runner; the hook blocks edits in this repo without it.
- Only the user sets branch protection and reviewers; you list what to set.
- Never overwrite an existing `.feature-workflow/config.env` by hand; the script keeps it.
