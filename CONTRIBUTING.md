# Contributing to Cozy

Thank you for helping keep Cozy calm, accessible, and safe. This guide covers our work rhythm, bounty claim rules, and pull request checks.

## 20-Hour Sovereign Baseline

Contributors work asynchronously and choose their own schedule. We cap expected weekly effort at **20 hours** to prevent burnout and reward thoughtful, maintainable changes over rush merges.

- Take breaks freely and update your task status when stepping away.
- Prefer small, atomic pull requests that one reviewer can read in minutes.
- Never sacrifice accessibility, privacy, or tests to hit a deadline.

## Bounty Claim Lifecycle

Work items live on `https://track.sunshade.icu` under project `cozy`.

1. Pick an unassigned item tagged `bounty-candidate`.
2. Claim the item before writing code to start your lease:
   - **4-hour lease** for micro-chores (docs, small style fixes, isolated copy tweaks).
   - **24-hour lease** for standard engineering tasks (components, hooks, tests, bug fixes).
3. Branch off `staging` using the exact ref ID:
   ```powershell
   git checkout staging
   git pull --ff-only origin staging
   git checkout -b feat/<TASK-REF-ID>
   ```
4. Implement the deliverable strictly within the task's `agent_prompt` scope.
5. Open your pull request targeting **`staging`** (never `main`).
6. If you cannot finish before your lease expires, post a brief status note and release the claim so others can continue.

## Commit Sign-Off (DCO) & Linking

Every commit must include a Developer Certificate of Origin sign-off (`-s`) and the tracker `external_ref_id`:

```powershell
git commit -s -m "feat(cozy): [TASK-REF-ID] concise summary of change"
```

Include the `external_ref_id` in your pull request description so automated sync links your commits and PR status back to the tracker.

## Local Sandbox Setup

You do not need live Supabase or Cloudflare R2 secrets to contribute UI, utility, or test changes:

```powershell
npm install --legacy-peer-deps
Copy-Item .env.example .env.local
npm run seed:mock
npm run dev
```

See [`README.md`](README.md) and [`ARCHITECTURE.md`](ARCHITECTURE.md) for design tokens and off-limits founder-only boundaries.

## Pre-PR Verification Checks

All pull requests must pass these checks locally before review:

```powershell
npx tsc --noEmit
npm run lint
npm test
npm run build
```

For UI changes, also run `npm run dod:ui` against a local production server.

## Hard Rules

- Do **not** add `.sql` migration files in this repository; schema changes live in `sunshade-db-platform`.
- Do **not** commit secrets, tokens, `.env.local`, or hardcoded personal file paths.
- Do **not** add fake runtime data outside `lib/mock/` or `tests/`.
- Do **not** weaken authentication, redirect sanitization, cookie scoping, or location vault privacy invariants.
