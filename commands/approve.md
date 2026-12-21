---
description: "Human only: approve a feature's spec (red check, then lock and commit)"
argument-hint: '<id> | --phase <n>'
disable-model-invocation: true
allowed-tools: Bash(acproof approve:*), Bash(echo:*)
---
The human ran `acproof approve` with this command. Its output, then its exit code:

!`acproof approve $ARGUMENTS 2>&1; echo "exit $?"`

If the last line is not `exit 0`, acproof did not approve (with --phase: not every feature): tell the human which and why, in its words, and what it says to do.
Every AC test failing in the red check is expected: it shows each test can fail. Tell the human the result in a sentence or two, then end your turn. Run nothing else.
