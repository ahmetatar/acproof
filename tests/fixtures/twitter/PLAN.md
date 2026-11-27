---
status: ready                  # draft | ready   (feature specs are written only against a ready plan)
owner: product-owner
approved_at: 2026-11-26
---

<!-- LOCKED FILE: derived from INTENT.md. Changes only through a spec/plan PR.
     Feature status is not kept here: it comes from each feature's spec and report (featwrk plan status). -->

# Plan

## Intent coverage
Every capability the intent asks for, quoted, and the feature that delivers it. A feature with no row here is not in the intent.

| Intent (quoted) | Feature |
|-----------------|---------|
| "Users sign up and sign in with e-mail and password" | feature-02-accounts |
| "Everyone has a profile: username, display name, bio and avatar" | feature-04-profiles |
| "avatar" / "can attach at most 4 images to a post" (image upload) | feature-03-media-upload |
| "Users share short posts of at most 280 characters, can attach at most 4 images to a post and can delete their own post" | feature-05-posts |
| "They can follow and unfollow other users" | feature-06-follows |
| "On the home page, the posts of the people they follow flow from newest to oldest" | feature-07-home-timeline |
| "Posts can be liked, replied to and reposted" | feature-08-interactions |
| "When someone follows me, likes my post or replies to it, I get a notification" | feature-09-notifications |
| "There should be user and post search, and finding posts by #hashtag" | feature-10-search |
| "A Twitter-like social app" (the flows above working together) | feature-11-end-to-end |
| "No direct messaging for now; it comes in the next release" | out of scope: the intent defers it to a later release |

## Open questions
"What" questions the intent does not answer. A ready plan has none.
- —

## Stack
How the app is built. Read from the repo when the code exists; chosen by the human when it does not.
Feature specs take their gates from here.
- **Runtime:** TypeScript on Node.js 22, npm
- **Web / API:** Fastify (API), React with Vite (web app)
- **Data:** PostgreSQL 16 (Docker Compose for local and test runs); uploaded files on the server's filesystem
- **Tests:** Vitest (unit, integration), Playwright (e2e)
- **Gates:** `npm test`; `npm run lint && npm run build`
- **Foundation:** feature-01-foundation

<!-- One entry per feature, in build order. A feature is one PR that can be merged and verified on its own.
     Depends on: only features listed above it. Provides / Uses: contracts between features
     (API, data model, events); every feature named in Uses is also in Depends on.
     The last feature covers the intent's end-to-end flows. -->

## feature-01-foundation: Project foundation
- **Depends on:** —
- **Scope:** project skeleton per the Stack: server and web app, PostgreSQL with migrations, configuration, test runners and the gate commands, `GET /api/health`; no user-visible behaviour
- **Provides:** server app and route registration, database access and migrations (`npm run db:migrate`), configuration from environment variables, the gate commands, `GET /api/health`
- **Uses:** —

## feature-02-accounts: Sign up and sign in with e-mail and password
- **Depends on:** feature-01-foundation
- **Scope:** sign up, sign in, sign out with e-mail + password; session handling. No e-mail verification; password reset is not in this release
- **Provides:** `User` (id, email), authenticated session / current-user API
- **Uses:** —

## feature-03-media-upload: Image upload and storage
- **Depends on:** feature-02-accounts
- **Scope:** an authenticated user uploads an image and gets a reference to it; serving stored images. JPEG, PNG or WebP, at most 5 MB, for avatars and post images
- **Provides:** `Media` (id, url, owner) and upload API
- **Uses:** feature-02-accounts: current user

## feature-04-profiles: User profiles
- **Depends on:** feature-02-accounts, feature-03-media-upload
- **Scope:** username, display name, bio, avatar; view any profile, edit my own. The username (3–15 characters: a–z, 0–9, _; unique, case-insensitive) is picked once after sign up and cannot be changed. Every profile is public
- **Provides:** `Profile` (user id, username, display name, bio, avatar), profile API, profile page
- **Uses:** feature-02-accounts: `User`, current user; feature-03-media-upload: `Media`

## feature-05-posts: Create and delete posts
- **Depends on:** feature-02-accounts, feature-03-media-upload, feature-04-profiles
- **Scope:** post up to 280 characters with up to 4 images; delete my own post; a profile shows its posts. Posts cannot be edited and are public. Deleting a post removes its likes and reposts; its replies stay
- **Provides:** `Post` (id, author, text, media, created_at), `post.created` / `post.deleted` events, post API
- **Uses:** feature-02-accounts: current user; feature-03-media-upload: `Media`; feature-04-profiles: `Profile`

## feature-06-follows: Follow and unfollow
- **Depends on:** feature-04-profiles
- **Scope:** follow / unfollow from a profile; follower and following counts and lists
- **Provides:** `Follow` (follower, followee), `user.followed` event, follow API
- **Uses:** feature-04-profiles: `Profile`

## feature-07-home-timeline: Home timeline
- **Depends on:** feature-05-posts, feature-06-follows
- **Scope:** home page lists posts of followed users, newest first, paginated. It includes my own posts and the replies and reposts of people I follow
- **Provides:** timeline API and home page
- **Uses:** feature-05-posts: `Post`; feature-06-follows: `Follow`

## feature-08-interactions: Like, reply and repost
- **Depends on:** feature-05-posts
- **Scope:** like a post, reply to a post (a reply is a post), repost; counts on each post. Plain repost only, no quote. A like and a repost can be undone
- **Provides:** `Like`, `Repost`, reply link on `Post`; `post.liked`, `post.replied`, `post.reposted` events
- **Uses:** feature-05-posts: `Post`, post API

## feature-09-notifications: Notifications
- **Depends on:** feature-06-follows, feature-08-interactions
- **Scope:** notify a user when someone follows them, likes or replies to their post; notification list. In-app only, not for reposts; unread count, opening the list marks all read
- **Provides:** notification API and page
- **Uses:** feature-06-follows: `user.followed`; feature-08-interactions: `post.liked`, `post.replied`

## feature-10-search: Search users, posts and hashtags
- **Depends on:** feature-04-profiles, feature-05-posts
- **Scope:** search users and posts; #hashtags in posts are links that list the posts with that hashtag. Users by username or display name, posts by the words in their text, newest first
- **Provides:** search API and page, hashtag page
- **Uses:** feature-04-profiles: `Profile`; feature-05-posts: `Post`, `post.created` / `post.deleted`

## feature-11-end-to-end: End-to-end flows of the app
- **Depends on:** feature-07-home-timeline, feature-09-notifications, feature-10-search
- **Scope:** the intent's flows across features (sign up → profile → post → follow → timeline → like/reply → notification → search) verified together; navigation between the pages
- **Provides:** —
- **Uses:** —
