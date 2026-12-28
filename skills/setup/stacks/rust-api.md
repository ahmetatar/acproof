# Stack contract: Rust HTTP API

Applies when the app is an HTTP API in Rust with no UI of its own. Everything here is settled; ask only the Ask
list. What each section must settle: `CONTRACT.md` next to this file.

## Ask

Project name, data store (none, SQLite, or PostgreSQL).

## Tools

| Job | Tool |
|---|---|
| Toolchain | stable Rust, the release installed here, pinned in `rust-toolchain.toml` with `clippy` and `rustfmt` |
| Edition | 2024 |
| HTTP | axum on tokio |
| Validation | serde types at the handler (`Json<T>`, `Path<T>`), checked there |
| Tests | cargo-nextest; API tests call the app in-process (`tower::ServiceExt::oneshot`) |
| Property tests | proptest (a dependency of the `acceptance` crate) |
| Lint | `cargo fmt --check`, `cargo clippy` with `-D warnings` |
| Package manager | cargo, `Cargo.lock` committed, every command `--locked` |
| Data | none; SQLite with `rusqlite`; or PostgreSQL with `sqlx` (no compile-time query checks) and a `compose.yaml` |
| Evaluator drives the app | `curl` |

Never add: a `build.rs` the app does not need, `cargo-make` or a `Makefile`, an ORM unless a feature needs one,
`.cargo/config.toml` (aliases, runners and env there reach every cargo command), or a second test runner.

## Layout

```
Cargo.toml                the app's package, and `[workspace] members = ["acceptance"]`
rust-toolchain.toml
src/
  lib.rs                  `pub fn app() -> Router`: the routes, no listening (the tests call it)
  main.rs                 reads config, binds, serves, stops on Ctrl-C
  config.rs               every environment variable, read and checked once
  <module>/mod.rs         routes and their types; <module>/service.rs the logic, no axum types
  db/                     connection and migrations, if there is a store
tests/<module>.rs         the builder's tests (unit tests may also sit in `#[cfg(test)]` modules in src/)
acceptance/
  Cargo.toml              package `acceptance`, publish = false; depends on the app by path
  src/lib.rs              the AC tests' helpers: drive `app()` as an HTTP client would; `property()` (below)
  tests/<feature>_<name>.rs   one AC test each (cargo finds only files directly in tests/); only acproof runs them
.env.example              every variable config.rs reads, with a safe local value
.gitignore                /target, .env
```

`GET /health` answers 200 once the app can serve requests.

## Gates and AC tests

```
cargo fmt --check
cargo clippy --workspace --exclude acceptance --all-targets --locked -- -D warnings
cargo-nextest nextest run --workspace --exclude acceptance --locked
```

`testRoots`: `["acceptance", "tests"]`. `runTarget`: `"--test {stem}"`. `watchPaths`: `[".cargo", ".config"]`.
`regression`: `["integration", "unit"]`. `retest`: `[]` (CI runs every AC type).

An AC's Run is `cargo-nextest nextest run -p acceptance --test <feature>_<name> --locked --run-ignored all`: cargo
picks a test by its
target, not its path, hence the `runTarget`. The gates leave out the `acceptance` crate, so none compiles an AC
test; `cargo fmt` only reads them. The Run calls the `cargo-nextest` binary, not `cargo nextest`: an alias in a
`.cargo/config.toml` would stand in for `cargo nextest`. Its exit code: 0 when the tests passed; 100 for a failing
assertion; 101 for a test that does not build or a target that is missing; 4 when the file holds no test
(nextest's rule, which is why the tests run on it; `cargo test` exits 0 there). `--run-ignored all` runs an
`#[ignore]` test too: without it, nextest passes a file whose other tests pass.

A property AC test starts its `proptest!` block with `#![proptest_config(acceptance::property())]`. In
`acceptance/src/lib.rs`:

```rust
use proptest::test_runner::{Config, RngSeed};

/// A fixed seed and run count, so every run tries the same inputs; only `acproof check --fuzz` sets the variables.
pub fn property() -> Config {
    let number = |name: &str, fixed: u32| std::env::var(name).map_or(fixed, |v| v.parse().expect(name));
    Config {
        cases: number("ACPROOF_FUZZ_RUNS", 100),
        rng_seed: RngSeed::Fixed(number("ACPROOF_FUZZ_SEED", 1).into()),
        failure_persistence: None,
        ..Config::default()
    }
}
```

## REFERENCES.md

- Build: `cargo build --locked`
- Exercise: `PORT=3000 cargo run --locked` (PostgreSQL: `docker compose up -d` first), ready when
  `curl -fsS localhost:3000/health` returns 200; then `curl` against `http://localhost:3000`, with the seed data and
  test accounts listed; stop with Ctrl-C or SIGINT to the `cargo run` process (PostgreSQL: `docker compose down`).
- Limits: third-party services with no local stand-in; ACs that need them are Type: manual. The root `Cargo.toml`,
  `.config/nextest.toml` and a `.cargo/config.toml` (target runner, env) are app-side files an AC run reads;
  `acproof check` lists a change to them (`watchPaths`).

## CI

In `ci.acproof.yml`: the runner's rustup installs the toolchain `rust-toolchain.toml` names on the first cargo command;
`taiki-e/install-action` with `tool: cargo-nextest`. One job: the AC tests call the app in-process.

Proven with Rust 1.100.0, axum 0.8.9, tokio 1.54, cargo-nextest 0.9.154 (2026-12-17), CI on GitHub Actions `ubuntu-latest`;
the property helper with proptest 1.12 (2026-12-25), locally.
