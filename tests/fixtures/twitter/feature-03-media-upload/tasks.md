<!-- LOCKED FILE: written with the spec, before implementation. Progress goes to progress.md. -->

# Tasks — feature-03-media-upload

Each task is a vertical slice that can be verified on its own. The agent takes a task only when every task in
"Depends on" is `verified` in progress.md.

## T-01: Media table, file storage and upload API
- **Depends on:** —
- **Area:** `db/migrations/`, `src/server/media/`
- **Covers AC:** AC-01 (upload part), AC-02, AC-03, AC-04
- **Verify:** `npm test -- media`
- **Out of scope:** serving files

## T-02: Serving stored media
- **Depends on:** T-01
- **Area:** `src/server/media/`
- **Covers AC:** AC-01, AC-05
- **Verify:** `npm test -- media`
- **Out of scope:** resizing, caching layers in front of the server
