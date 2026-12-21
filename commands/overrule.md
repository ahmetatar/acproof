---
description: 'Human only: record an evaluator verdict you found wrong, so later evaluators learn from it'
argument-hint: '<id> <AC-NN> --verdict <pass|fail> --note "<what you saw>"  |  <id> <AC-NN> --retire --note "<why>"'
disable-model-invocation: true
allowed-tools: Bash(acproof overrule:*), Bash(echo:*)
---
The human ran `acproof overrule` with this command. Its output, then its exit code:

!`acproof overrule $ARGUMENTS 2>&1; echo "exit $?"`

If the last line is not `exit 0`, acproof refused or failed: tell the human why, in its words, and what it says to do.
Tell the human the result in a sentence or two, then end your turn. Run nothing else.
