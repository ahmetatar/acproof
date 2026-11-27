---
id: feature-03-media-upload
title: Image upload and storage
status: ready
tracker: TW-3
owner: product-owner
approved_at: 2026-11-26
allow_test_changes:
---

<!-- LOCKED FILE: once merged, it changes only through a separate PR from a spec/<id> branch.
     A feature PR that touches it fails the PR guard. -->

## 1. Goal
Profiles need an avatar and posts can carry up to 4 images. Both need the same thing first: a signed-in user uploads
an image and gets a stable reference to it that anyone can view. This feature provides that upload and serving, and
the `Media` contract that feature-04-profiles and feature-05-posts attach to their records.

## 2. Scope
- In scope: an upload endpoint for signed-in users, storing the file, serving it publicly by its id, the `Media` record.
- Out of scope (non-goals): any page or upload control (the avatar picker is in feature-04-profiles, the post composer in
  feature-05-posts); resizing, thumbnails, cropping; removing EXIF metadata; deleting media; cleaning up media that is never
  attached; animated images.

## 3. Behaviour
Allowed: JPEG, PNG and WebP, at most 5 MB (5 242 880 bytes) per file. The type is detected from the file's content
(magic bytes), not from its name or the `Content-Type` the client sends. The same rules apply to avatars and post images.

```
POST /api/media          multipart/form-data, one file in the field "file"; needs a signed-in user
  201 → { id, url, ownerId, contentType, sizeBytes, createdAt }
  400 → { error: "NO_FILE" }               (no "file" field, or an empty file)
  401 → { error: "UNAUTHENTICATED" }
  413 → { error: "FILE_TOO_LARGE" }        (more than 5 242 880 bytes)
  415 → { error: "UNSUPPORTED_TYPE" }      (content is not JPEG, PNG or WebP)

GET /media/{id}          public, no sign-in needed
  200 → the stored bytes, Content-Type = the detected type, Cache-Control: public, max-age=31536000, immutable
  404 → { error: "MEDIA_NOT_FOUND" }
```

### Contract provided to later features
- **`Media`**: `id` (UUID), `url` (`/media/{id}`), `ownerId` (the `User.id` from feature-02-accounts that uploaded it),
  `contentType` (`image/jpeg` | `image/png` | `image/webp`), `sizeBytes`, `createdAt` (UTC timestamp).
  A stored file never changes; the same `id` always returns the same bytes.
- **Attaching**: a feature that attaches media to its own record (avatar, post images) accepts media ids from the
  client and must reject an id that does not exist or whose `ownerId` is not the current user. This feature provides
  `getMedia(id)` → `Media | null` for that check.

### Contract used
- feature-02-accounts: `requireUser(request)` for the upload endpoint; `User.id` as `ownerId`.

## 4. Acceptance criteria
| ID | Criterion | Scenario | Verification |
|----|-----------|----------|--------------|
| AC-01 | A signed-in user uploads a JPEG, a PNG and a WebP image and gets 201 with a `Media`; `GET` on its `url` returns the same bytes with the right Content-Type, without sign-in | acceptance/scenarios.md#ac-01 | integration |
| AC-02 | An upload without a signed-in user returns 401 and stores nothing | acceptance/scenarios.md#ac-02 | integration |
| AC-03 | A file of exactly 5 242 880 bytes is accepted; one byte more returns 413 `FILE_TOO_LARGE` and stores nothing | acceptance/scenarios.md#ac-03 | integration |
| AC-04 | A file whose content is not JPEG, PNG or WebP returns 415 `UNSUPPORTED_TYPE`, whatever its name or Content-Type | acceptance/scenarios.md#ac-04 | integration |
| AC-05 | `GET /media/{id}` for an unknown id returns 404 `MEDIA_NOT_FOUND` | acceptance/scenarios.md#ac-05 | integration |

Gates for every task:
- [ ] `npm test` passes
- [ ] `npm run lint && npm run build` passes
- [ ] Existing tests are not deleted, skipped or weakened (enforced by the PR guard)

## 5. Context
- Stack and gates: the plan's `## Stack`.
- Related code: `src/server/auth/` (`requireUser`, feature-02-accounts); configuration and `db/migrations/` (feature-01-foundation)
- Reference pattern: `src/server/accounts/` (route → service → repository, same error format)

## 6. Constraints
- Files are stored on the server's filesystem under the directory set in the `MEDIA_DIR` environment variable
  (read through the foundation's configuration, required at start-up);
  the `Media` record is stored in PostgreSQL. Object storage (S3 and similar) is not in this feature.
- The stored file name is the media id; the uploaded file name is never used as a path.
- New dependencies: allowed: one multipart parser. Type detection uses the magic bytes directly, without a library.
- File names and file contents are never logged.

## 7. Edge cases and errors
- A request larger than 5 242 880 bytes is cut off while it is read (the server does not read the whole body first) and gets 413.
- More than one file, or a file in a field other than `file`: 400 `NO_FILE` if `file` is missing; extra fields are ignored.
- A file that starts with valid JPEG, PNG or WebP magic bytes but is otherwise broken is accepted (no decoding in this feature).
- `GET /media/{id}` with an id that is not a UUID: 404 `MEDIA_NOT_FOUND`.

## 8. When unsure
The agent decides how (naming, internal structure, test fixtures) and stops on any what (behaviour, data, scope) this spec does not answer.
- Stop and ask (optional): a dependency outside the list in section 6 is needed
