---
description: 'Human only: record an evaluator verdict you found wrong, so later evaluators learn from it'
argument-hint: '<id> <AC-NN> --verdict <pass|fail> --note "<what you saw>"  |  <id> <AC-NN> --retire --note "<why>"'
disable-model-invocation: true
allowed-tools: Bash(acproof overrule:*)
---
The human ran `acproof overrule` with this command. Its output:

!`acproof overrule $ARGUMENTS`

Tell the human the result in a sentence or two, then end your turn. Run nothing else.
