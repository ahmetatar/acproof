# Stack contract: .NET HTTP API

Applies when the app is an HTTP API on .NET in C# with no UI of its own. Everything here is settled; ask only the
Ask list. What each section must settle: `CONTRACT.md` next to this file.

## Ask

Project name, data store (none, SQLite, or PostgreSQL).

## Tools

| Job | Tool |
|---|---|
| Runtime | .NET, the current LTS SDK installed here, pinned in `global.json` (`rollForward: latestFeature`) |
| Language | C#, `Nullable` and `ImplicitUsings` on, `TreatWarningsAsErrors` |
| HTTP | ASP.NET Core minimal APIs (`dotnet new web`) |
| Validation | at the endpoint, before the logic: binding to typed parameters and records, checked there |
| Tests | xUnit v3 on Microsoft.Testing.Platform (`xunit.v3.mtp-v2`); API tests host the app in-process with `WebApplicationFactory<Program>` (`Microsoft.AspNetCore.Mvc.Testing`) |
| AC tests | file-based apps (`dotnet run --file`), one `.cs` file per AC |
| Lint | `dotnet format --verify-no-changes` and the SDK's analyzers (warnings are errors) |
| Package manager | NuGet; `packages.lock.json` per project committed; test package versions central in `tests/Directory.Packages.props`, exact |
| Data | none; SQLite with `Microsoft.Data.Sqlite`; or PostgreSQL with `Npgsql` and a `compose.yaml` |
| Evaluator drives the app | `curl` |

Never add: a Dockerfile unless asked, an ORM unless a feature needs one, MediatR or another in-process message bus,
a repository layer over the data access, AutoMapper, Swashbuckle, floating package versions (`10.0.*`), a second
test framework, or `dotnet test` over the AC tests.

## Layout

```
global.json                  the SDK, and "test": { "runner": "Microsoft.Testing.Platform" }
<Name>.slnx                  src/Api, tests/Api.Tests and tests/Support; never the AC tests
Directory.Build.props        the app's settings (Nullable, ImplicitUsings, TreatWarningsAsErrors, lock files)
src/Api/
  Program.cs                 builds and runs the app; ends with `public partial class Program;` (the tests host it)
  Modules/<Name>/
    <Name>Endpoints.cs       the routes and their validation (a `Map<Name>` extension on the app)
    <Name>Service.cs         the logic, no ASP.NET types
  Data/                      connection and migrations, if there is a store
tests/
  Directory.Build.props      every test setting (below); stops MSBuild reading the app's
  Directory.Build.targets    empty; stops MSBuild reading an app-side one
  Directory.Packages.props   the test packages' exact versions
  xunit.runner.json          `{"failSkips": true}`: a skipped test fails the run
  Api.Tests/                 the builder's tests, one class per module (in the solution)
  Support/                   the AC tests' helpers and fixtures: a class library (OutputType Library) that hosts
                             the app with WebApplicationFactory<Program>; in the solution, so the gates build it
  acceptance/<feature>/<Name>.cs   one AC test each; only acproof runs them
.gitignore                   `dotnet new gitignore`
```

`tests/Directory.Build.props` sets `TargetFramework`, `Nullable`, `ImplicitUsings`, `TreatWarningsAsErrors`,
`OutputType` `Exe`, `UseMicrosoftTestingPlatformRunner` `true` and `PublishAot` `false`, and copies
`xunit.runner.json` next to every test build:
`<None Include="$(MSBuildThisFileDirectory)xunit.runner.json" CopyToOutputDirectory="PreserveNewest" Visible="false" />`. A file-based app is
published AOT by default, which turns reflection-based JSON off in the test host: the app's endpoints then fail
in the AC test though they work when run.

An AC test file starts with its directives, then one test class:

```csharp
#:project ../../Support/Support.csproj
#:package xunit.v3.mtp-v2
```

`GET /health` answers 200 once the app can serve requests.

## Gates and AC tests

```
dotnet build <Name>.slnx
dotnet format <Name>.slnx --verify-no-changes
dotnet test --solution <Name>.slnx
```

`testRoots`: `["tests"]`. `runTarget`: `"{path}"`. `watchPaths`: `[]` (what steers a run sits at the root).
`regression`: `["integration", "unit"]`.

An AC's Run is `dotnet run --file tests/acceptance/<feature>/<Name>.cs`. The solution does not hold the AC tests, so
no gate builds or runs them. Its exit code: 0 when the tests passed; 2 for a failing assertion; 1 for a file that
does not build or is missing; 8 when the file holds no test (Microsoft.Testing.Platform's rule, which is why the AC
tests run on it); 2 for a skipped test (`failSkips`; xunit passes one by default). The two `tests/Directory.Build.*` files keep the app's MSBuild files out of an AC run: without
the `.targets` one, an app-side `Directory.Build.targets` can switch the runner off and make an empty run pass.

## REFERENCES.md

- Build: `dotnet restore <Name>.slnx --locked-mode && dotnet build <Name>.slnx`
- Exercise: `dotnet run --project src/Api --urls http://localhost:5080` (PostgreSQL: `docker compose up -d` first),
  ready when `curl -fsS localhost:5080/health` returns 200; then `curl` against `http://localhost:5080`, with the
  seed data and test accounts listed; stop with Ctrl-C or SIGTERM to the `dotnet run` process (PostgreSQL:
  `docker compose down`).
- Limits: third-party services with no local stand-in; ACs that need them are Type: manual. `NuGet.config` and
  `global.json` are app-side files an AC run reads (package sources, the SDK).

## CI

In `ci.acproof.yml`: `actions/setup-dotnet` with `global-json-file: global.json`, then
`dotnet restore <Name>.slnx --locked-mode`. One job: the AC tests host the app in-process.

Proven with .NET SDK 10.0.405, xunit.v3.mtp-v2 3.2.2, Microsoft.AspNetCore.Mvc.Testing 10.0.16 (2026-12-17), CI on GitHub Actions `ubuntu-latest`.
