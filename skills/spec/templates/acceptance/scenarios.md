<!-- LOCKED FILE: written and approved with the spec, BEFORE implementation.
     User-facing, executable, measurable. -->

# Acceptance scenarios — <feature id>

## AC-01
- **Criterion:** <same sentence as AC-01 in the spec>
- **Type:** e2e | integration | property | differential
- **Preconditions:** <seed data, user role, feature flag>
- **Entry point:** <URL / screen / endpoint / CLI command>
- **Steps:**
  1. <action> — selector: `<[data-testid=...]>`
  2. ...
- **Expected:** <visible result / HTTP status / response field / DB state>
- **Evidence:** <screenshot, step trace, response body — the agent attaches it in progress.md>
- **Test file:** `<tests/e2e/...spec.ts>` (the test implements this scenario step by step)

## AC-02
...

## Invariants (optional, property-test candidates)
- Round-trip: <encode → decode = original>
- Invariant: <e.g. balance is never negative>
- Idempotency: <running twice equals running once>
