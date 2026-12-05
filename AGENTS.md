<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

# Cozy agent rules

These rules are mandatory for human contributors and AI agents.

## Git and review scope

- Target `staging` for normal pull requests.
- Keep documentation-only changes inside `docs/**`, root Markdown files, and the explicitly allowed environment template file.
- Never commit secrets, tokens, private keys, or real credential values.
- Do not rewrite git history or force-push shared branches.

## Database ownership

- Do not create or edit `.sql` files, migration folders, or database migration tooling in this repository.
- The `cozy` schema, RPC definitions, indexes, triggers, constraints, and RLS policies are owned by `sunshade-db-platform`.
- This repository may query the shared `cozy` schema, but it does not own that schema.
- Do not mutate Supabase `auth` schema objects. The existing health-check read of `auth.users` is the only accepted use in this codebase.
- Prefer schema-scoped calls such as `.schema('cozy')`. Do not add new unscoped RPC aliases when a schema-scoped equivalent exists.

## Supabase correctness

- Always inspect and handle the `{ error }` result from Supabase queries, mutations, auth calls, and RPC calls.
- Do not ignore `authError` or proceed as though a missing user is authenticated.
- Use `createServerClient` for user-scoped server work that must respect cookies and RLS.
- Use `createServiceClient` only in server-only code after explicit authentication and authorization checks.
- Never import or call `createServiceClient` from a Client Component.
- Never expose `SUPABASE_SERVICE_ROLE_KEY` through `NEXT_PUBLIC_` variables, logs, responses, or committed files.
- When editing older code that violates these rules, bring the touched path into compliance.

## Security and privacy invariants

- Treat `cozy.post_locations` as a vault table. Browser code must not query it.
- Never return `exact_lat`, `exact_lng`, or `postcard_pin` in public feed, page, or API payloads.
- Public feed location data must remain limited to the precision-4 geohash.
- Preserve the `.sunshade.icu` shared-cookie behavior only for real SunShade domains.
- Keep Supabase cookies secure in non-local production and `sameSite: 'lax'`.
- Always sanitize `next` and redirect targets. Reject absolute, protocol-relative, and untrusted external redirect URLs.
- Do not weaken the development bypass-auth guard. `NEXT_PUBLIC_BYPASS_AUTH` and `BYPASS_AUTH` must never be set in production.
- Server Actions are directly callable POST endpoints. Authenticate and authorize every action internally.

## Data integrity

- Do not add fake runtime data, fabricated metrics, hardcoded placeholder media URLs, or production-path mock responses.
- Test fixtures belong in `tests/` or explicitly named test harnesses.
- Do not treat Zustand or other browser state as authoritative for points, group membership, ownership, roles, or moderation state.
- Use atomic database RPCs for point transfers and balances in production paths. Do not replace them with non-atomic client or multi-write fallbacks.
- Local fallbacks for R2, sticker catalog rows, porch items, or push subscriptions are development conveniences, not production truth.

## Documentation

- Canonical documentation lives in `docs/`.
- Keep `docs/meta.json` limited to `.mdx` files that actually exist.
- Verify every documented route, table, RPC, package, environment variable, and domain against source before writing it down.
- Write in direct plain language. Move security and cryptography details into architecture or security sections instead of the overview.

## Definition of Done

Before moving UI work to review:

- `npx tsc --noEmit` passes with zero errors.
- `npm test` passes.
- `npm run build` succeeds.
- `npm run dod:ui` passes against a local production server.
