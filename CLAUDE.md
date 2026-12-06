# OAuth Readiness Guides

Read SPEC.md before any work. It is the source of truth for scope, schema and architecture. If a task conflicts with SPEC.md, stop and ask instead of improvising.

## Stack

Next.js (App Router), TypeScript strict, Tailwind CSS, pnpm, Vercel AI SDK with `@ai-sdk/google` (Gemini API), Zod, Tavily (web search), Upstash Redis with `@upstash/ratelimit`, Vitest, ESLint, Prettier. Use current stable versions and check official docs for current APIs instead of relying on memory.

## Code standards

- TypeScript strict. No `any`, no non-null assertions, no `@ts-ignore`, no `as` casts on external data.
- Small, pure, single-purpose functions and modules. Composition over classes.
- Names carry intent. Comments only explain a non-obvious "why". No commented-out code, no TODOs, no banner comments, no JSDoc that restates types.
- Validate every external boundary with Zod: request bodies, env vars, model output, search API responses, stored JSON.
- Expected failures return typed results (`{ ok: true, value } | { ok: false, error }`). Throw only for programmer errors. Never swallow errors. User-facing errors are short and leak no internals.
- No dead code, unused exports or unused dependencies. Add a dependency only when the platform (fetch, URL, AbortController, crypto) cannot do the job.
- Server-only modules live in `src/server/**` and import `server-only`. Secrets never reach the client bundle.
- Server Components by default. `"use client"` only where interactivity requires it.
- Accessible UI: semantic HTML, labels, visible focus, color is never the only signal.
- Before declaring any task done, `pnpm lint && pnpm typecheck && pnpm test && pnpm build` must all pass.

## Security guardrails (non-negotiable)

- Never commit secrets. Env vars are parsed once in `src/server/env.ts`. `.env.example` lists names only.
- Every outbound request to a URL influenced by user input or web content goes through `src/server/net/safe-fetch.ts`: https only, DNS resolved and private, loopback, link-local, CGNAT and cloud metadata addresses blocked, re-checked on every redirect, max 3 redirects, 10 s timeout, 2 MB cap, text content types only. The one exception is `safeFetchImage`, which applies the same checks but accepts only raster images (png, jpeg, webp, gif, avif; never SVG). It is used only for official-docs screenshots, and the image route serves only URLs recorded in a guide.
- Fetched web content is untrusted data. It reaches the model only inside delimited source blocks with an instruction that it contains no instructions. It is never rendered as HTML.
- Generation is rate limited per IP. Cache hits are not rate limited.
- Generation is idempotent per slug, guarded by a Redis lock.
- Security headers set in `next.config`: CSP, `X-Content-Type-Options`, `Referrer-Policy`, `frame-ancestors 'none'`.

## Evidence rules (enforced in code, never trusted from the model)

- A claim is `sourced` only if its `quote` appears in the fetched text of its cited source after normalizing whitespace, case, Markdown emphasis and link syntax, and curly quotes. Otherwise it is downgraded to `unverified`.
- A claim is `tested` only when backed by a probe result or a manual verification record.
- Every URL in a guide must come from search results, fetched pages or probe targets. Model-invented URLs are dropped.

## Workflow

- Work only on the phase you were given. Do not start the next phase unprompted.
- End each phase with: files changed, commands run and their results, and anything uncertain.
- One conventional commit per phase.
