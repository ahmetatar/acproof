---
description: "Human only: approve a feature's spec (red check, then lock and commit); --build then builds it"
argument-hint: '<id> | --phase <n> [--build]'
disable-model-invocation: true
allowed-tools: Bash(acproof approve:*), Bash(echo:*)
---
The human ran `acproof approve` with this command. Its output, then its exit code:

!`acproof approve $ARGUMENTS 2>&1; echo "exit $?"`

If the last line is not `exit 0`, tell the human what was not approved and why, in its words, and what it says to do (with `--build` the approval can stand while the build did not start: it says so). Then end your turn: nothing is to be built.
Every AC test failing in the red check is expected: it shows each test can fail.

With `exit 0` and no `--build` in `$ARGUMENTS`: tell the human the result in a sentence or two, and what its last line before `exit 0` says: nothing is pushed yet, and the command that starts the build. Then end your turn. Run nothing else.

With `exit 0` and `--build`: the human asked for the build too, and `acproof start` has run. When the output says there is nothing the agent can move on, tell the human and end your turn. Otherwise the build is open and its branch is checked out: tell the human the approval's result in a sentence, then follow the implement skill now; its step 1's `acproof start` has run, so go on with the reading in that step.
