---
feature: <feature id>
commit: <full SHA of the verified commit, from git rev-parse HEAD>
verified_at: <YYYY-MM-DD>
---

<!-- Written by the verify skill for one commit. The PR guard requires, for every AC in the spec:
     Result: pass, Evidence, and an Auditor verdict starting with "pass"; and evidence/mutations.json
     (featwrk mutate) for the same commit with a caught mutant per AC.
     After that commit only progress.md and evidence/ may change; any code change
     (also a rebase) means verifying again. -->

# Verification report — <feature id>

Mutation results: [evidence/mutations-results.md](mutations-results.md) (written by featwrk mutate)

## Gates
- `<test command>`: <exit code, result>
- `<lint/build command>`: <exit code, result>

## AC-01
- **Result:** <pass | fail | not-verified — reason>
- **Test:** `<test file>` — `<command>`: <result>
- **Evidence:** <step trace, screenshot path, response body; for a failure, what happened>
- **Mutation:** <M-NN: bug → status, for each of this AC's rows in evidence/mutations-results.md>
- **Auditor:** <pass | fail | insufficient-evidence> — <reason>

## Limits
- Not covered by the tests: ...
- Invented fixtures (not captured from the real system): ...
- Not verified: <what, and why>
