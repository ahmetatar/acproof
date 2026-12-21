---
description: 'Human only: sign off an AC the report marks needs-human'
argument-hint: '<id> <AC-NN> --note "<what you checked and saw>"'
disable-model-invocation: true
allowed-tools: Bash(acproof signoff:*), Bash(echo:*)
---
The human ran `acproof signoff` with this command. Its output, then its exit code:

!`acproof signoff $ARGUMENTS 2>&1; echo "exit $?"`

A `Signed off …` line means it worked; the exit code is then the feature's state (0 done, 2 an AC still needs a human, 1 the agent has work left). Without that line acproof refused: tell the human why, in its words, and what it says to do.
Tell the human the result in a sentence or two, then end your turn. Run nothing else.
