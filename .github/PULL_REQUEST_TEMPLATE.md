## What and why

<!-- The change and the reason. Link the issue; workflow changes need an agreed issue first. -->

## Checklist

- [ ] `npm test` passes
- [ ] A new check has a test that shows the way past it failing; a way past it that stays open is in docs/guarantees.md
- [ ] No test weakened or deleted, or the reason is in the commit message
- [ ] Docs, skills and agents describe the change; `CHANGELOG.md` updated for user-visible changes
- [ ] `test/example/RUN.md` rebuilt if acproof's output changed; extensions' tests run if `src/sdk.js` or the extension API changed
