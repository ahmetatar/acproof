# typed-markdown (vendored)

acproof reads and checks its Markdown files (PLAN.md, spec.md, tasks.md, progress.md, DESIGN.md) with
[typed-markdown](https://github.com/ahmetatar/typed-markdown). It is vendored so that the plugin runs without
`npm install`.

| | |
|---|---|
| Version | 0.3.0 (tag `v0.3.0`, commit `a0f4b3a`) |
| File | `typed-markdown.mjs` = the package's `dist/project.mjs`: the library and its project layer in one file that imports only Node built-ins |
| sha256 | `c5b43e24b6fdc365d37b2cba67892df4b4a436c8eefd432deceb10979c3bf1f1` |
| Licenses | `LICENSE` (typed-markdown, MIT); `LICENSES.md` (the bundled Markdown parser) |

To update: build the new tag (`npm ci && node scripts/build.mjs` in a clean checkout of typed-markdown), copy
`dist/project.mjs` here as `typed-markdown.mjs` and `dist/LICENSES.md` as `LICENSES.md`, and update the table and
`VENDORED` in `test/schemas.test.js`. Don't edit the file by hand.
