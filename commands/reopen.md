---
description: 'Human only: unlock an approved spec so it can change'
argument-hint: '<id>'
disable-model-invocation: true
allowed-tools: Bash(acproof reopen:*), Bash(echo:*)
---
The human ran `acproof reopen` with this command. Its output, then its exit code:

!`acproof reopen $ARGUMENTS 2>&1; echo "exit $?"`

If the last line is not `exit 0`, acproof refused or failed: tell the human why, in its words, and what it says to do.
Tell the human the result in a sentence or two, then end your turn. Run nothing else.
