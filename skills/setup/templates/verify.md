<!-- WORKFLOW FILE: changes only through a workflow/* PR. Every command here was run in this repo and worked.
     How to start, drive and stop this app for e2e acceptance scenarios. Read by the feature-workflow verify skill. -->

# Run this app

## Start
- **Prepare:** <one-time steps: install, env file, start the database, migrate>
- **Start:** <command that starts the app, run in the background>
- **Ready when:** <check that the app is up, e.g. `curl -fs http://localhost:3000/api/health`, and how long to wait>

## Drive
- **Base URL:** <e.g. http://localhost:3000>
- **Client:** <how scenarios drive the app, e.g. Playwright through `npm run test:e2e`>
- **Test data:** <how to seed a user or data a scenario needs, and how to reset it>

## Stop
- **Stop:** <command that stops everything Start started>
- **Clean up:** <reset the database, remove uploaded files, or —>
