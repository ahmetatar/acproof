---
name: plan
description: 'Turn what the user wants to build into PLAN.md: the intent, the features, their dependencies and build order. Also answers what to do next. Use when the user describes an app or a set of features, asks for a plan or roadmap, wants to change the plan, or asks what is next. Triggers: "plan the app", "here is what I want to build", "break this into features", "change the plan", "what is next".'
---

# Plan

`<features-dir>/PLAN.md` holds the intent and the features. `acproof plan` checks it and prints the build order; `acproof next` prints what can be worked on now.

1. Write the human's description under `## Intent` in their words. Do not summarise or improve it.
2. Split it into features: each one PR that can be verified on its own, small enough to spec in one session. One ``### `<id>` <title>`` each under `## Features`, with `- **Depends:**` (ids, left out when none) and the scope in one or two lines. `acproof card plan` prints the format.
   A feature whose scope relies on another feature's behaviour or data (its rules, its records, its states) lists it in Depends, even when the order would come out right without it.
   The skeleton, gates and `REFERENCES.md` come from setup (setup skill), not from a feature: in a project without code, run setup first. Put the end-to-end flows across features in a last feature that depends on them.
3. Add no feature the intent does not ask for. Anything you think is missing is a question for the human, not a feature.
4. Run `acproof plan` until it is clean. Show the human the order and ask the open questions; their answers go into the
   plan.
5. What next: `acproof next` (each feature read on its own branch; a dependency counts once it is merged into the local base). Features listed together do not depend on each other and can be built in parallel. `acproof plan` also prints each feature's phase (its dependency level): the human can take a whole phase at once: its specs (spec skill), `/acproof:approve --phase <n>`, then "build phase <n>" (implement skill).
