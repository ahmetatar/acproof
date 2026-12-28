# Stack contract: Python HTTP API

Applies when the app is an HTTP API in Python with no UI of its own. Everything here is settled; ask only the Ask
list. What each section must settle: `CONTRACT.md` next to this file.

## Ask

Project name, data store (none, SQLite, or PostgreSQL).

## Tools

| Job | Tool |
|---|---|
| Runtime | CPython, the newest stable release uv offers, pinned in `.python-version` |
| Package manager | uv (`uv init --app --package`), `uv.lock` committed; every command runs as `uv run --locked` |
| Type check | mypy, `strict = true` in `pyproject.toml` |
| HTTP | FastAPI, served by uvicorn |
| Validation | pydantic models and typed parameters at the route |
| Tests | pytest; API tests call the app in-process with FastAPI's `TestClient` (httpx) |
| Property tests | Hypothesis (a dev dependency) |
| Lint | ruff (`ruff check`, `ruff format --check`) |
| Data | none; SQLite with the standard `sqlite3`; or PostgreSQL with `psycopg` and a `compose.yaml` |
| Evaluator drives the app | `curl` |

Never add: pip, poetry or a `requirements.txt`, black, isort or flake8 (ruff does it), tox or nox, a Dockerfile unless
asked, an ORM unless a feature needs one, pytest plugins the tests do not need, or pytest settings in
`pyproject.toml`.

## Layout

```
src/<name>/
  app.py                  builds the FastAPI app and includes each module's router
  config.py               every environment variable, read and checked once
  modules/<module>/
    routes.py             an APIRouter, the request and response models
    service.py            the logic, no FastAPI types
  db/                     connection and migrations, if there is a store
tests/
  pytest.ini              every pytest setting (below)
  conftest.py             fixtures shared by both kinds of test (the TestClient); fails a run with a skipped test
  helpers/                helpers and fixtures; `property.py` (below)
  unit/test_<module>.py   the builder's tests
  acceptance/<feature>/test_<name>.py   one AC test each; only acproof runs them
pyproject.toml            the app, its dependencies, `[tool.mypy] strict = true`
.python-version
.env.example              every variable config.py reads, with a safe local value
.gitignore                .venv/, __pycache__/, .mypy_cache/, .ruff_cache/, .hypothesis/, .env
```

`tests/pytest.ini`:

```ini
[pytest]
addopts = -p no:cacheprovider --strict-markers --disable-plugin-autoload
```

pytest takes the first `pytest.ini` it finds going up from the test it runs, and loads `conftest.py` files only from
there down, so an app-side `pyproject.toml` or `conftest.py` never reaches an AC run. `--disable-plugin-autoload`
keeps a pytest plugin that comes in as a dependency out of it; `-p no:cacheprovider` keeps test output out of the
test roots.

pytest passes a run with a skipped or xfailed test; `tests/conftest.py` fails it:

```python
_skipped: list[str] = []


def pytest_runtest_logreport(report: pytest.TestReport) -> None:
    if report.skipped:
        _skipped.append(report.nodeid)


def pytest_sessionfinish(session: pytest.Session, exitstatus: int) -> None:
    # a skipped or xfailed test proves nothing: the run fails
    if _skipped and exitstatus == 0:
        session.exitstatus = 1
```

`GET /health` answers 200 once the app can serve requests.

## Gates and AC tests

```
uv run --locked ruff check
uv run --locked ruff format --check
uv run --locked mypy src
uv run --locked pytest tests/unit
```

`testRoots`: `["tests"]`. `runTarget`: `"{path}"`. `watchPaths`: `[]` (what steers a run sits at the root).
`regression`: `["integration", "unit"]`. `retest`: `[]` (CI runs every AC type).

An AC's Run is `uv run --locked pytest tests/acceptance/<feature>/test_<name>.py`. mypy checks only `src` and pytest
runs only `tests/unit`, so no gate imports an AC test; ruff only reads them. Its exit code: 0 when the tests passed;
1 for a failing assertion or a skipped test; 2 for a file that does not import; 4 for a missing file; 5 when the
file holds no test.

A property AC test has `@rule` above `@given(...)`, from `helpers.property`. `tests/helpers/property.py`:

```python
import os
from collections.abc import Callable
from typing import Any

from hypothesis import HealthCheck, seed, settings


def rule(test: Callable[..., Any]) -> Callable[..., Any]:
    # a fixed seed and run count, so every run tries the same inputs; only `acproof check --fuzz` sets the variables
    limits = settings(
        max_examples=int(os.environ.get("ACPROOF_FUZZ_RUNS", "100")),
        database=None,
        deadline=None,
        suppress_health_check=[HealthCheck.function_scoped_fixture],
    )
    return seed(int(os.environ.get("ACPROOF_FUZZ_SEED", "1")))(limits(test))
```

A pytest fixture is made once for all of a test's inputs: the test makes the state each input needs itself.

## REFERENCES.md

- Build: `uv sync --locked`
- Exercise: `uv run --locked uvicorn <name>.app:app --port 8000` (PostgreSQL: `docker compose up -d` first), ready
  when `curl -fsS localhost:8000/health` returns 200; then `curl` against `http://localhost:8000`, with the seed
  data and test accounts listed; stop with Ctrl-C or SIGTERM to the `uv run` process (PostgreSQL:
  `docker compose down`).
- Limits: third-party services with no local stand-in; ACs that need them are Type: manual. `pyproject.toml` and
  `uv.lock` are app-side files an AC run reads (the dependencies).

## CI

In `ci.acproof.yml`: `astral-sh/setup-uv`, then `uv sync --locked` (uv installs the Python `.python-version` names). One
job: the AC tests call the app in-process.

Proven with Python 3.14.0, uv 0.9.11, FastAPI 0.168, pytest 9.2, ruff 0.17, mypy 2.5 (2026-12-17), CI on GitHub Actions `ubuntu-latest`; the
property helper with Hypothesis 6.179 (2026-12-25), locally.
