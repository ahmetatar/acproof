<!-- LOCKED FILE: written and approved with the spec, BEFORE implementation.
     User-facing, executable, measurable. -->

# Acceptance scenarios — feature-02-accounts

## AC-01
- **Criterion:** A visitor signs up with a valid e-mail and password, lands on `/` signed in, and `GET /api/me` returns their e-mail
- **Type:** e2e
- **Preconditions:** empty database; no session cookie
- **Entry point:** `/signup`
- **Steps:**
  1. Type ` Ada@Example.com ` into the e-mail field — selector: `[data-testid=signup-email]`
  2. Type `correct horse 1` into the password field — selector: `[data-testid=signup-password]`
  3. Click the submit button — selector: `[data-testid=signup-submit]`
  4. Request `GET /api/me` from the same browser context
- **Expected:** the URL is `/`; `[data-testid=signout-button]` is visible; `GET /api/me` returns 200 `{ id, email: "ada@example.com" }`;
  the `session` cookie is set with `HttpOnly`, `Secure` and `SameSite=Lax`
- **Evidence:** screenshot after each step; network `POST /api/auth/signup` → 201; `GET /api/me` response body; cookie attributes
- **Test file:** `tests/e2e/accounts.spec.ts`

## AC-02
- **Criterion:** Sign-up with an e-mail that is already registered, in any letter case, returns 409 `EMAIL_TAKEN` and creates no account
- **Type:** integration
- **Preconditions:** a user `ada@example.com` exists
- **Entry point:** `POST /api/auth/signup`
- **Steps:**
  1. `POST /api/auth/signup { "email": "ada@example.com", "password": "another pass 2" }`
  2. `POST /api/auth/signup { "email": "ADA@Example.COM", "password": "another pass 2" }`
  3. Count the users with e-mail `ada@example.com`
- **Expected:** both requests return 409 `{ "error": "EMAIL_TAKEN" }` and set no cookie; the count is 1
- **Evidence:** both response bodies and statuses; the count query result
- **Test file:** `tests/integration/accounts/signup.test.ts`

## AC-03
- **Criterion:** Sign-up with an invalid e-mail or a password outside 8–128 characters returns 400 with the matching code and creates no account
- **Type:** integration
- **Preconditions:** empty database
- **Entry point:** `POST /api/auth/signup`
- **Steps:** send each body below and record status and response:
  1. `{ "email": "ada", "password": "correct horse 1" }` → `INVALID_EMAIL`
  2. `{ "email": "ada@example", "password": "correct horse 1" }` → `INVALID_EMAIL`
  3. `{ "password": "correct horse 1" }` → `INVALID_EMAIL`
  4. `{ "email": "ada@example.com", "password": "7 chars" }` (7 characters) → `INVALID_PASSWORD`
  5. `{ "email": "ada@example.com", "password": <129 × "a"> }` → `INVALID_PASSWORD`
  6. `{ "email": "ada@example.com", "password": <8 × "a"> }` and `{ "email": "bob@example.com", "password": <128 × "a"> }` → 201 (boundaries accepted)
- **Expected:** steps 1–5 return 400 with the code shown and create no user; step 6 returns 201 twice; afterwards exactly 2 users exist
- **Evidence:** status and body per request; final user count
- **Test file:** `tests/integration/accounts/signup.test.ts`

## AC-04
- **Criterion:** Sign-in with the right password signs the user in; a wrong password and an unknown e-mail both get 401 `INVALID_CREDENTIALS` and the same message
- **Type:** e2e
- **Preconditions:** a user `ada@example.com` with password `correct horse 1`; no session cookie
- **Entry point:** `/signin`
- **Steps:**
  1. Sign in with `ada@example.com` / `wrong horse 1` — selectors: `[data-testid=signin-email]`, `[data-testid=signin-password]`, `[data-testid=signin-submit]`
  2. Sign in with `nobody@example.com` / `correct horse 1`
  3. Sign in with ` ADA@example.com ` / `correct horse 1`
- **Expected:** after steps 1 and 2 the URL stays `/signin`, `[data-testid=signin-error]` shows "Wrong e-mail or password." and
  `POST /api/auth/signin` returns 401 `{ "error": "INVALID_CREDENTIALS" }` with identical bodies; after step 3 the URL is `/`
  and `GET /api/me` returns `ada@example.com`
- **Evidence:** screenshot after each step; the three `POST /api/auth/signin` responses
- **Test file:** `tests/e2e/accounts.spec.ts`

## AC-05
- **Criterion:** After sign-out the old session cookie no longer works: `GET /api/me` with it returns 401
- **Type:** integration
- **Preconditions:** a user `ada@example.com` signed in; its `session` cookie value saved
- **Entry point:** `POST /api/auth/signout`
- **Steps:**
  1. `POST /api/auth/signout` with the cookie
  2. `GET /api/me` sending the saved cookie value again
- **Expected:** step 1 returns 204 and clears the cookie; step 2 returns 401 `{ "error": "UNAUTHENTICATED" }`
- **Evidence:** both responses, the `Set-Cookie` header of step 1
- **Test file:** `tests/integration/accounts/session.test.ts`

## AC-06
- **Criterion:** The password is never stored, returned or logged in plain text
- **Type:** integration
- **Preconditions:** empty database; server log captured
- **Entry point:** `POST /api/auth/signup`, `POST /api/auth/signin`
- **Steps:**
  1. Sign up with `ada@example.com` / `correct horse 1`
  2. Sign in with the same credentials, then once with `wrong horse 1`
  3. Read the stored user row; search all response bodies and the captured log for `correct horse 1` and `wrong horse 1`
- **Expected:** the stored password field is an argon2id or bcrypt hash (starts with `$argon2id$` or `$2b$`) and is not the password;
  neither password appears in any response body or log line
- **Evidence:** the stored hash prefix; the search result (0 matches) over responses and log
- **Test file:** `tests/integration/accounts/password-storage.test.ts`

## Invariants (optional, property-test candidates)
- E-mail normalisation is idempotent: normalise(normalise(x)) = normalise(x).
- For any password p of 8–128 characters: sign up with p, then sign in with p succeeds, and sign in with any p' ≠ p fails.
