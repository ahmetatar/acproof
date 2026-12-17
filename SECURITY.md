# Security policy

feature-workflow exists to keep an AI agent from passing its own work. A way for the agent to get past a check is
therefore a security issue as well as a bug: changing a locked spec or test unseen, writing or forging the
evaluator's verdicts, running a human-only command, turning the hooks off, or getting a feature called done
(`fw status` exit 0, or a passing `fw check` in CI) that is not done for its code.

The ways past that are already known, and why they stay open, are in
[docs/guarantees.md](docs/guarantees.md#known-limits). A report that one of them reaches further than that page
says is welcome too.

## Supported versions

Fixes go to `main` and to the latest release.

## Reporting a vulnerability

Please report it privately through
[GitHub's private vulnerability reporting](https://github.com/ahmetatar/feature-workflow/security/advisories/new),
not in a public issue. Include the commands or the agent's tool calls that get past the check, and the version or
commit.

You will get an answer within 7 days. Once a fix is ready, the advisory is published with credit to you unless you
ask otherwise.
