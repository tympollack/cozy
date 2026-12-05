# Cozy

Cozy is a progressive web app for sharing calm photos of real living spaces. People post Light and Dark photos, browse a positivity-focused feed, join groups, pool points, and build a small dollhouse or village presence.

Canonical documentation lives in [`docs/`](docs/index.mdx):

- [Overview](docs/index.mdx)
- [Architecture and trust boundaries](docs/architecture.mdx)
- [Local setup and verification](docs/setup.mdx)

## Technology

| Layer | Technology |
| --- | --- |
| Framework | Next.js 16 App Router with React 19 |
| Styling | Tailwind CSS 4 |
| Client state | Zustand with persisted browser storage |
| Auth and database | Supabase Auth and the shared `cozy` Postgres schema |
| Image storage | Cloudflare R2 through the S3-compatible API |
| Image optimization | Cloudflare Image Resizing and Sharp |
| Shared UI | `@digitalcanopy/ui` |
| Comment moderation | OpenAI Moderation API when configured |
| PWA support | `next-pwa`, web app manifest, offline upload queue, and service-worker handlers |
| Tests | Vitest with Node and jsdom projects |

## Quick start

Cozy does not have a zero-secret full runtime mode. Static checks and tests can run without secrets, but the browser app needs real Supabase configuration.

```powershell
npm install --legacy-peer-deps
if (-not (Test-Path .env.local)) { Copy-Item .env.local.example .env.local }
```

Fill in the required Supabase values in `.env.local`. Then apply the schema from the sibling database repository:

```powershell
Set-Location ../sunshade-db-platform
supabase db push
Set-Location ../cozy
```

Run that database command only when the checkout is linked to the intended non-production Supabase project. Database release decisions belong to `sunshade-db-platform`.

Start the app:

```powershell
npm run dev
```

See [docs/setup.mdx](docs/setup.mdx) for the full environment variable table, optional R2 and OpenAI configuration, and troubleshooting.

## Verification

Run these commands before opening a pull request:

```powershell
npx tsc --noEmit
npm test
npm run build
```

Vercel uses the webpack-compatible production build:

```powershell
npm run build:vercel
```

## Privacy and location

Public feed data uses a precision-4 geohash rather than exact coordinates. If a user opts in to location sharing, current upload code passes exact coordinates to the schema-owned `cozy.upload_post` RPC for the vault-backed verification model. Exact coordinates and postcard verification data must remain inside the protected `cozy.post_locations` boundary and must never appear in public feed, page, or API responses.

## Repository boundaries

- Do not add SQL migrations here. Database schema, RPCs, indexes, triggers, and RLS policies belong in `sunshade-db-platform`.
- Do not use the Supabase service-role client in browser code.
- Do not treat Zustand state as authoritative for points, membership, ownership, or roles.
- Do not add fake production data, hardcoded placeholder media URLs, or fabricated metrics.
- Target `staging` for normal pull requests.
