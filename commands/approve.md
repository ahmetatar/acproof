---
description: "Human only: approve a feature's spec (red check, then lock and commit)"
argument-hint: '<id> | --phase <n>'
disable-model-invocation: true
allowed-tools: Bash(fw approve:*)
---
The human ran `fw approve` with this command. Its output:

!`fw approve $ARGUMENTS`

Every AC test failing in the red check is expected: it shows each test can fail. Tell the human the result in a sentence or two, then end your turn. Run nothing else.
