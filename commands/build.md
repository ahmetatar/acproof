---
description: "Build an approved feature, or a phase, until it is done"
argument-hint: '<id> | --phase <n>'
disable-model-invocation: true
allowed-tools: Bash(acproof start:*), Bash(echo:*)
---
The human asked for this build and ran `acproof start --build` with this command. Its output, then its exit code:

!`acproof start --build $ARGUMENTS 2>&1; echo "exit $?"`

If the last line is not `exit 0`, or the state it prints is `DRAFT`, `NEEDS-HUMAN` or `DONE`, there is nothing to build: tell the human why, in its words, and what it says to do, then end your turn.
Otherwise the build is open and its branch is checked out. Follow the implement skill now: its step 1's `acproof start` has run, so go on with the reading in that step.
