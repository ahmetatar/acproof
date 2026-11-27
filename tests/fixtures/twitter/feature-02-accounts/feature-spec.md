---
id: feature-02-accounts
title: Sign up and sign in with e-mail and password
status: ready
tracker: TW-2
owner: product-owner
approved_at: 2026-11-26
allow_test_changes:
---

<!-- LOCKED FILE: once merged, it changes only through a separate PR from a spec/<id> branch.
     A feature PR that touches it fails the PR guard. -->

## 1. Goal
Nothing in the app works without knowing who the user is: profiles, posts, follows and notifications all belong to a user.
This feature lets a person create an account with an e-mail and a password, sign in, stay signed in and sign out.
It also provides the user and current-user contract every later feature uses.

## 2. Scope
- In scope: sign-up and sign-in pages, sign out, the session cookie, the `User` record, the current-user API
  and the authentication check other features put in front of their endpoints.
- Out of scope (non-goals): e-mail verification and password reset (not in this release, per the plan); username,
  display name and avatar (feature-04-profiles); sign-in with Google or other providers; rate limiting of sign-in attempts;
  deleting an account.

## 3. Behaviour
Pages: `/signup` and `/signin`, each with an e-mail field, a password field and a submit button, and a link to the other page.
After a successful sign-up or sign-in the user lands on `/`. A signed-in user who opens `/signup` or `/signin` is sent to `/`.
A "Sign out" button on `/` signs out and opens `/signin`.

Input rules:
- E-mail: leading and trailing whitespace is trimmed and it is lower-cased before it is checked or stored.
  It must contain exactly one `@` with text on both sides and a dot in the part after `@`; at most 254 characters.
- Password: 8 to 128 characters, any characters. It is not trimmed.

```
POST /api/auth/signup   { email, password }
  201 → { id, email }  + session cookie           (the user is signed in)
  400 → { error: "INVALID_EMAIL" } | { error: "INVALID_PASSWORD" }
  409 → { error: "EMAIL_TAKEN" }

POST /api/auth/signin   { email, password }
  200 → { id, email }  + session cookie
  400 → { error: "INVALID_EMAIL" }                 (not an e-mail at all)
  401 → { error: "INVALID_CREDENTIALS" }           (unknown e-mail or wrong password: same response)

POST /api/auth/signout
  204 → session ended, cookie cleared              (also 204 without a session)

GET /api/me
  200 → { id, email }
  401 → { error: "UNAUTHENTICATED" }
```

Error messages on the pages:

| Code | Message |
|------|---------|
| `INVALID_EMAIL` | "Enter a valid e-mail address." |
| `INVALID_PASSWORD` | "The password must be 8 to 128 characters." |
| `EMAIL_TAKEN` | "This e-mail is already registered." |
| `INVALID_CREDENTIALS` | "Wrong e-mail or password." |

### Contract provided to later features
- **`User`**: `id` (UUID, never changes), `email` (lower-case, unique), `created_at` (UTC timestamp).
  Later features reference a user only by `id`.
- **Session**: an opaque random token in the cookie `session` (`HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/`),
  valid for 30 days from sign-in, stored server-side so sign-out ends it at once.
- **Current user**: one server-side function `requireUser(request)` that returns the signed-in `User` or responds
  `401 { error: "UNAUTHENTICATED" }`. Every endpoint of later features that needs a signed-in user uses it. `GET /api/me` is the client-side equivalent.

## 4. Acceptance criteria
| ID | Criterion | Scenario | Verification |
|----|-----------|----------|--------------|
| AC-01 | A visitor signs up with a valid e-mail and password, lands on `/` signed in, and `GET /api/me` returns their e-mail | acceptance/scenarios.md#ac-01 | e2e |
| AC-02 | Sign-up with an e-mail that is already registered, in any letter case, returns 409 `EMAIL_TAKEN` and creates no account | acceptance/scenarios.md#ac-02 | integration |
| AC-03 | Sign-up with an invalid e-mail or a password outside 8–128 characters returns 400 with the matching code and creates no account | acceptance/scenarios.md#ac-03 | integration |
| AC-04 | Sign-in with the right password signs the user in; a wrong password and an unknown e-mail both get 401 `INVALID_CREDENTIALS` and the same message | acceptance/scenarios.md#ac-04 | e2e |
| AC-05 | After sign-out the old session cookie no longer works: `GET /api/me` with it returns 401 | acceptance/scenarios.md#ac-05 | integration |
| AC-06 | The password is never stored, returned or logged in plain text | acceptance/scenarios.md#ac-06 | integration |

Gates for every task:
- [ ] `npm test` passes
- [ ] `npm run lint && npm run build` passes
- [ ] Existing tests are not deleted, skipped or weakened (enforced by the PR guard)

## 5. Context
- Stack and gates: the plan's `## Stack` (TypeScript, Node.js, Fastify, React, PostgreSQL, Vitest, Playwright).
- Related code: the skeleton from feature-01-foundation: `src/server/` (route registration, config), `src/web/`,
  `db/migrations/` (`npm run db:migrate`).
- Reference pattern: `src/server/health/` (route → service, error format `{ error: "CODE" }`).
- e2e scenarios run through the project's `.claude/skills/verify`.

## 6. Constraints
- New dependencies: allowed: one password-hashing library (argon2id or bcrypt). Anything else: stop and ask.
- Passwords are stored only as a slow salted hash (argon2id or bcrypt).
- E-mail addresses, passwords and session tokens are never logged.
- Public API: new, as in section 3.

## 7. Edge cases and errors
- Empty body or a missing field: 400 with `INVALID_EMAIL` for a missing e-mail, `INVALID_PASSWORD` for a missing password.
- Two sign-ups with the same e-mail at the same time: exactly one succeeds, the other gets 409 `EMAIL_TAKEN` (unique constraint on `email`).
- An expired or unknown session cookie: treated as signed out (401 on `GET /api/me`, the pages show sign-in).
- Sign-in with the e-mail in a different letter case or with surrounding spaces succeeds (normalised as on sign-up).

## 8. When unsure
The agent decides how (naming, internal structure, test fixtures) and stops on any what (behaviour, data, scope) this spec does not answer.
- Stop and ask (optional): a dependency outside the list in section 6 is needed
