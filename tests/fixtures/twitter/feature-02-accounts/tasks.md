<!-- LOCKED FILE: written with the spec, before implementation. Progress goes to progress.md. -->

# Tasks — feature-02-accounts

Each task is a vertical slice that can be verified on its own. The agent takes a task only when every task in
"Depends on" is `verified` in progress.md.

## T-01: Users table and sign-up API
- **Depends on:** —
- **Area:** `db/migrations/`, `src/server/accounts/`
- **Covers AC:** AC-02, AC-03, AC-06
- **Verify:** `npm test -- accounts`
- **Out of scope:** sessions beyond setting the cookie on sign-up, pages

## T-02: Sessions: sign-in, sign-out, `GET /api/me`, `requireUser`
- **Depends on:** T-01
- **Area:** `src/server/accounts/`, `src/server/auth/`
- **Covers AC:** AC-04 (API part), AC-05, AC-06
- **Verify:** `npm test -- accounts`
- **Out of scope:** pages

## T-03: Sign-up and sign-in pages, sign-out button
- **Depends on:** T-02
- **Area:** `src/web/accounts/`, `src/web/home/`
- **Covers AC:** AC-01, AC-04
- **Verify:** `npm run test:e2e -- accounts`
- **Out of scope:** profile setup (feature-04-profiles)
