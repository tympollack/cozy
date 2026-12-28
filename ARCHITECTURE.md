# Cozy Architecture & Trust Boundaries

This document maps how data flows through Cozy, how location privacy is enforced, and which areas remain founder-only. Deep operational details also live in [`docs/architecture.mdx`](docs/architecture.mdx).

## Technology stack

| Layer | Technology |
| --- | --- |
| Framework | Next.js `16.2.10` App Router with React `19.2.4` |
| Styling | Tailwind CSS 4 with tokens in [`app/globals.css`](app/globals.css) |
| Client state | Zustand (`store/useCozyStore.ts`) with persisted browser storage |
| Auth & Database | Supabase Auth (`.sunshade.icu` cookie SSO) and the shared `cozy` Postgres schema |
| Media storage | Cloudflare R2 via the S3-compatible API (`lib/r2.ts`) |
| Shared packages | `@digitalcanopy/analytics`, `@digitalcanopy/assets`, `@digitalcanopy/health`, `@digitalcanopy/security`, `@digitalcanopy/ui` |
| Testing | Vitest (Node + jsdom projects) and Playwright `dod:ui` audit harness |

## Data flow

```mermaid
flowchart LR
  Browser["Browser / PWA Client"] -->|"UI interactions"| Zustand["Zustand Cache (store/useCozyStore.ts)"]
  Browser -->|"Page loads & Server Actions"| Next["Next.js 16 App Router"]
  Next -->|"RLS user queries (createServerClient)"| Supabase["Supabase Postgres (cozy.*)"]
  Next -->|"Privileged RPCs after authz (createServiceClient)"| Supabase
  Next -->|"Sharp optimize + S3 upload"| R2["Cloudflare R2 Storage"]
  R2 -->|"Optimized room images"| Browser
  Next -->|"Exact coords (vault only)"| Vault["cozy.post_locations"]
  Supabase -->|"Precision-4 geohash only"| Next
```

1. Clients capture Light and Dark room photos and cache transient UI state in [`store/useCozyStore.ts`](store/useCozyStore.ts).
2. Zustand is never authoritative for points, group membership, ownership, roles, or moderation state.
3. Server Components, Server Actions (`app/actions/*`), and Route Handlers (`app/api/*`) verify identity before touching Supabase or R2.
4. `npm run seed:mock` writes deterministic local fixtures when `NEXT_PUBLIC_COZY_MOCK_MODE=true` so contributors can build and test without live credentials.

## Privacy guarantees

- Public feeds return only `obfuscated_location_hash` at **Geohash Precision 4** (~45 km × 45 km cell).
- Raw `exact_lat`, `exact_lng`, and `postcard_pin` fields never appear in public feeds, page payloads, or API responses.
- When a user opts in to location sharing, `uploadPost` passes exact coordinates exclusively into the `cozy.upload_post` RPC, which isolates them in `cozy.post_locations`.
- Browser code must never query `cozy.post_locations`.
- Session cookies use `sameSite: 'lax'`, `secure` in non-local production, and share `.sunshade.icu` strictly on SunShade domains.

## Off-limits founder-only boundaries

External contributors and automated agents must **not** modify these areas without explicit maintainer approval:

- `sunshade-db-platform/supabase/migrations/*` — This repository owns zero `.sql` migrations; all schema, RPC, trigger, and RLS changes live in `sunshade-db-platform`.
- `app/auth/*`, `app/api/auth/*`, and `app/actions/devAuthActions.ts` — Authentication, SSO callbacks, and development bypass guards.
- `lib/supabase.ts` — Server and service-role Supabase client factories and cookie scoping.
- `lib/env.ts` — Redirect sanitization (`sanitizeNextUrl`), Hub SSO URLs, and production bypass guards.
- `next.config.ts` security headers and CSP directives.

## Further reading

- [`README.md`](README.md) — Quick start and design tokens
- [`CONTRIBUTING.md`](CONTRIBUTING.md) — DCO sign-off and bounty claim rules
- [`docs/architecture.mdx`](docs/architecture.mdx) — Full route and RPC surface
- [`docs/setup.mdx`](docs/setup.mdx) — Environment variable reference
