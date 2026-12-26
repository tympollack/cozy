# Cozy

> *"It takes a village to stay cozy."*

Cozy is a positivity-only behavioral home and micro-space progressive web app. People share Light and Dark photos of real living spaces, browse a calm feed, join groups, pool points, and build a small dollhouse or village presence.

Canonical product and architecture notes also live in [`docs/`](docs/index.mdx):

- [Overview](docs/index.mdx)
- [Architecture and trust boundaries](ARCHITECTURE.md) ([docs/architecture.mdx](docs/architecture.mdx))
- [Local setup and verification](docs/setup.mdx)
- [Contributing and bounty guide](CONTRIBUTING.md)

## Quick start (zero-secret mock mode)

Run these commands from the repository root to boot Cozy locally without live Supabase or R2 keys:

```powershell
npm install --legacy-peer-deps
Copy-Item .env.example .env.local
npm run seed:mock
npm run dev
```

On macOS or Linux, replace the copy line with `cp .env.example .env.local`.

Run the test suite and checks at any time:

```powershell
npx tsc --noEmit
npm run lint
npm test
```

## Full runtime setup (Supabase + R2)

For live authentication, uploads, and database queries, replace the placeholder Supabase and R2 values in `.env.local`. Apply schema migrations from the sibling `sunshade-db-platform` repository instead of creating SQL files here. See [docs/setup.mdx](docs/setup.mdx) for every verified environment variable.

## Design tokens

Tokens are defined in [`app/globals.css`](app/globals.css) for sunlit light mode and candlelit dark mode.

| Token | Light mode | Dark mode | Role |
| --- | --- | --- | --- |
| `--cozy-amber` | `#d97736` | `#f59e0b` | Primary warm accent and interactive highlights |
| `--cozy-gold` | `#ca8a04` | `#fbbf24` | Shoppable pins, celebrations, and unlocked badges |
| `--cozy-bark` | `#543220` | `#f5d7c3` | Secondary text and grounded UI contrast |
| `--cozy-cream` | `#faf7f2` | `#14100e` | Primary app canvas background |

## Verification

Run these commands before opening a pull request against `staging`:

```powershell
npx tsc --noEmit
npm run lint
npm test
npm run build
```

Vercel uses the webpack-compatible production build:

```powershell
npm run build:vercel
```

For UI pull requests, also run `npm run dod:ui` against a local production server.

## Privacy and boundaries

- Public feeds expose only a precision-4 geohash (~45 km cell) and never return exact GPS coordinates.
- Exact coordinates (when opted in) belong strictly inside the server-only `cozy.post_locations` vault.
- Never add SQL migrations in this repository; `sunshade-db-platform` owns the `cozy` schema.
- Never import `createServiceClient` in Client Components or commit real secrets.
