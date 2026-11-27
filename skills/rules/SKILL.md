---
name: rules
description: 'Turn what features taught into project-wide "how" rules in RULES.md on the spec/rules branch, so later features start where earlier ones ended. Use when a feature has Proposed rules in progress.md, when the human states a rule for all features, or when a rule must change or go. Triggers: "proposed rules", "add a rule", "remember this for every feature", "lessons learned", "update RULES.md".'
---

# Rules

`<features-dir>/RULES.md` holds the project's "how" rules: naming, structure, test fixtures, tooling. The `spec` and
`implement` skills read it from base and follow every rule whose Applies to covers the work. It is locked: it changes
only on `spec/rules`, and the human approves every rule in that PR's review.
Needs the workflow installed (`.feature-workflow/config.env`); otherwise use the `setup` skill first.

## Steps

1. Collect the candidates: `## Proposed rules` in each feature's `progress.md` (on base or on the feature branch),
   or a rule the human states. Read the current RULES.md from base, if any.
2. Keep a candidate only when all hold:
   - it is a "how". A "what" (behaviour, data, scope) goes to a spec or the plan, never here;
   - it is backed: the human's answer (a `Resolved` line, or said in chat), or a check that failed and a fix that proved the cause;
   - it applies beyond the feature it came from;
   - no gate, lint or existing rule already covers it.
   Drop the rest and tell the human which and why.
3. `python3 "${CLAUDE_SKILL_DIR}/../../scripts/featwrk" rules start`. It creates `spec/rules` from base and, the first time,
   RULES.md from `${CLAUDE_SKILL_DIR}/templates/`.
4. Add each kept candidate as a `## R-NN` entry with Rule, Why, Source and Applies to, numbered after the highest id in the file.
   Change or remove an existing rule only when the human asks for it or a feature's evidence shows it is wrong.
5. Run `python3 .feature-workflow/bin/featwrk lint rules` and fix every problem.
6. Commit, open the PR `spec/rules` → base and end your turn. The human approves by merging; a rule they reject they delete in review.

## Rules

- RULES.md is written in English, whatever language the human uses; a rule the human gave in another language is translated faithfully.
- One rule per entry, one imperative sentence, checkable by reading the code or a command's output.
- Never write a rule the evidence does not back, and never word the human's answer more strongly than they did.
