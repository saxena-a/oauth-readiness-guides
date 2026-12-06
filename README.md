# OAuth Readiness Guides

Look up any app and learn how long it takes to get its OAuth app working in dev and approved for production: the steps, who does each one, what can block approval, and which facts are tested, sourced or uncertain. Submit an app that is not in the library and an agent researches its official docs and writes a shareable guide live.

**Live:** https://oauth-readiness-guides-beta.vercel.app
**MCP server:** `https://oauth-readiness-guides-beta.vercel.app/api/mcp` (setup: https://oauth-readiness-guides-beta.vercel.app/mcp)

## The problem

Before an agent's users can connect an app, the developer usually has to register an OAuth app with the provider and sometimes get it reviewed, verified or security-assessed. The docs rarely say whether that takes an hour or six weeks, so developers find out late, from scattered pages and support emails.

## Key decisions

- **Two tracks.** "Working in dev" (your own account or test users) and "approved for production" (any user, no warnings or caps) are different problems with different timelines. Every guide has both, each with its own steps and time estimate, because the second is where launches stall.
- **Actor tags.** Each step is tagged `developer` (needs your account, judgment or legal identity), `agent` (automatable) or `provider` (you are waiting on them). That answers "what can an agent do for me and where do I take over" step by step.
- **Evidence levels enforced in code.** A model drafts claims with a verbatim quote and a source. Code decides the level: `sourced` only if the quote is found in the fetched text of the cited page (whitespace, case, Markdown emphasis and links, and curly quotes normalized; words must match), `tested` only when a live probe or a manual verification record backs it, otherwise `unverified`. URLs the model invents are dropped. Nothing the model says about evidence is trusted.
- **Deterministic scoring.** Difficulty is not a model opinion. It starts at 1 and adds a point for each gate the guide links to a claim: production review, business verification, security assessment, no self-serve path. Labels: 1 Instant, 2 Easy, 3 Moderate, 4 Hard, 5 Gated. Each reason names its claim and evidence level.
- **Probes.** While a guide is written, the agent attempts what is possible without credentials: cited docs load, OpenID discovery, the authorize endpoint's response to a deliberately invalid client, and Composio's managed-auth directory with the toolkit's tools. Results are shown in a probe log and upgrade matching claims to `tested`.
- **Official sources only.** Research is restricted to the vendor's own domains. Resolve does not trust search ranking (which SEO spam games): the app's domain is checked directly, the chosen website must be named after the app, and parent-platform docs (WhatsApp on developers.facebook.com, LinkedIn on learn.microsoft.com) are accepted only when they are about the app. Forums and Q&A pages are excluded. Screenshots come from those official pages.
- **Curated vs generated.** Curated guides live in `data/guides/*.json`, produced by `pnpm seed` (never edited by hand) and can carry manual verification records. Generated guides are created on demand, stored in Redis and served instantly to the next visitor.
- **Usable outside the site.** Every guide is a page, a Markdown export (for a PR, issue or coding agent), JSON, and an MCP tool, so Claude, Cursor or any MCP client can look apps up and generate guides.

## Architecture

```
 Browser / MCP client
        │  POST /api/generate (SSE)        GET /apps/{slug}, /api/guides, /api/mcp
        ▼
 ┌──────────────────────────── Next.js (Vercel, Node.js runtime) ────────────────────────────┐
 │ rate limit per IP (new guides only) ─► slug lock ─► pipeline (streams stage events)       │
 │                                                                                           │
 │  1 resolve   Tavily + direct domain check ─► small model call ─► code verifies domains    │
 │  2 research  Tavily limited to official domains ─► 8 sources ─► screenshot candidates     │
 │  3 extract   one structured model call (Gemini, NVIDIA NIM fallback), sources as data     │
 │  4 probe     docs, OIDC discovery, authorize endpoint, Composio toolkit + tools ┐ parallel│
 │              confirm chosen screenshots ─────────────────────────────────────────┘        │
 │  5 verify    quote matching, probe evidence, URL allowlist, manual records, invariants   │
 │  6 score     deterministic rubric                                                         │
 │  7 save      Redis (generated) | data/guides/*.json (curated, via pnpm seed)              │
 └───────────────────────────────────────────────────────────────────────────────────────────┘
   every outbound fetch ─► src/server/net/safe-fetch.ts (https only, private/metadata IPs
   blocked on every redirect, 3 redirects, 10 s, 2 MB, text only; raster-only image mode)
```

Reads are cheap by design: each generated guide's summary is stored in a `guides:summaries` hash, so listing never loads whole guides; guide pages and lists go through Next.js `use cache` (a saved guide is cached until replaced, a miss for one second) and are invalidated when a new guide is saved; curated guide pages are prerendered at build time. The Composio tool list and the Markdown export load on demand instead of inside every guide page.

Code map: `src/server/pipeline/*` (stages), `src/server/llm/*` (the only place that calls models: retries, rate limits, fallback), `src/server/net/safe-fetch.ts`, `src/server/mcp/server.ts`, `src/lib/schema.ts` (Zod schema shared by everything), `src/app/*` (pages and routes). `SPEC.md` is the full specification.

## Local setup

Requirements: Node.js 24+, pnpm (the repo pins `pnpm@12.26.0`; `corepack enable` or `npx pnpm@12.26.0` works), and free accounts for Tavily, Upstash Redis and Gemini (or NVIDIA NIM).

```bash
pnpm install
cp .env.example .env   # fill in the values below
pnpm dev               # http://localhost:3000
```

## Environment variables

| Name                           | Required              | Purpose                                                                                    |
| ------------------------------ | --------------------- | ------------------------------------------------------------------------------------------ |
| `PRIMARY_PROVIDER`             | no (default `gemini`) | `gemini` or `nvidia`: which model provider is tried first.                                 |
| `GOOGLE_GENERATIVE_AI_API_KEY` | if Gemini is used     | Gemini API key.                                                                            |
| `GEMINI_MODEL_ID`              | if Gemini is used     | Model for extraction, e.g. a current Gemini Flash model.                                   |
| `GEMINI_LIGHT_MODEL_ID`        | no                    | Cheaper model for the small resolve call; falls back to `GEMINI_MODEL_ID`.                 |
| `NVIDIA_API_KEY`               | if NVIDIA NIM is used | Enables NVIDIA NIM as primary or as fallback when Gemini is rate limited.                  |
| `NVIDIA_MODEL_ID`              | if NVIDIA NIM is used | e.g. `minimaxai/minimax-m3.1-flash`.                                                       |
| `TAVILY_API_KEY`               | yes                   | Web search with page content.                                                              |
| `UPSTASH_REDIS_REST_URL`       | yes                   | Generated guides, locks, rate limits.                                                      |
| `UPSTASH_REDIS_REST_TOKEN`     | yes                   |                                                                                            |
| `COMPOSIO_API_KEY`             | no                    | Enables the Composio probe (managed auth and tools). Needs toolkits and tools read access. |
| `RATE_LIMIT_PER_HOUR`          | no (default `5`)      | New guides per IP per hour. Reading guides is never limited.                               |

Variables are validated once at startup in `src/server/env.ts`; a missing one fails with its name, never its value.

## Seeding the curated library

```bash
pnpm seed                    # the demo set in SPEC.md §4, sequentially, into data/guides/
pnpm seed "Google (Gmail)"   # one app
PRIMARY_PROVIDER=nvidia pnpm seed
pnpm generate Zoom           # one generated guide into Redis, with a printed report
```

The seed prints difficulty and reasons, both timelines with their basis, evidence counts, failed probes and open questions for each guide. Commit the JSON; do not edit it by hand. Manual checks go in `data/verification/{slug}.json` (format in SPEC.md §12) and are merged as `tested` evidence on the next run.

## Using it from an agent (MCP)

The site serves a stateless MCP server at `/api/mcp` with `list_guides`, `get_guide` and `generate_guide`.

```bash
claude mcp add --transport http oauth-readiness https://oauth-readiness-guides-beta.vercel.app/api/mcp
```

In Claude.ai or Claude Desktop, add it as a custom connector (Customize → Connectors → Add custom connector, no sign-in). VS Code with Copilot and other clients take the same URL as an HTTP server; the site's `/mcp` page has verified setup for each. `generate_guide` follows the same per-IP limit and lock as the website.

## Testing

```bash
pnpm lint && pnpm typecheck && pnpm test && pnpm build
```

Vitest covers the evidence rules (quote matching, probe upgrades, URL allowlist, manual record merge, invariants), scoring, the SSRF guard (private, loopback, link-local, CGNAT and metadata addresses, redirects, size and time caps, image mode), domain verification for resolve and research, screenshot parsing and attachment, the Composio probe including product mismatches, model retry and fallback, the MCP tools, and the Markdown export. No test calls a real API.

## Limitations

- **Nothing is set up for you.** Probes stop where credentials start: the agent never creates an OAuth app, submits a review or logs in. "Tested" means an endpoint or page responded as described, not that a full flow was completed.
- **Durations are mostly estimates.** Providers rarely publish review times; a duration is `sourced` only when a cited quote states it.
- **Verification is source-based and probe-based.** All six curated guides have records in `data/verification/` built from official pages: quote-matched findings and rejected misattributions, applied by the pipeline on re-seed. GitHub and Slack have been re-seeded with them; Gmail, Notion, HubSpot and Outlook still show the previous round until their next successful seed. Live probes check public endpoints. No provider setup was performed end to end: no OAuth app was registered, no review submitted and no consent completed on a real account. See [VERIFICATION.md](VERIFICATION.md).
- **Quote matching is near-literal.** Whitespace, case, Markdown emphasis and link syntax, and curly quotes are normalized on both sides; every word must still match. A paraphrase, or text split by other markup such as a table or list break, stays unverified.
- **Large toolkits.** Composio lists every tool, so a guide like GitHub's (984 tools) is several hundred KB.
- **Model variance.** Guides differ between runs and providers. Evidence levels make weak runs visible but do not prevent them.
- **Search coverage.** If an app's own domain is not `{name}.com` and search results are mostly spam, resolve refuses rather than guess; entering the website URL works around it.
- **Free-tier limits.** Gemini's free tier allows about 20 requests per model per day; beyond that generation falls back to NVIDIA NIM, which is slower (up to about four minutes on the 300 s route budget).
- **Point in time.** Guides record when they were generated; provider rules change after that.

## Scaling to 100 apps

- **Scheduled re-verification.** A cron job (Vercel Cron or a queue) re-runs probes daily and the full pipeline weekly per app, comparing results to the stored guide.
- **Drift detection.** Hash each cited source's text and each quote; when a quote disappears from its page, an endpoint's probe result changes or a Composio toolkit changes, mark the affected claims stale and queue the guide.
- **Human review queue.** Changes that move difficulty, production time or a rubric gate go to a reviewer before publishing; reviewers write verification records, which become `tested` evidence.
- **Provider-specific probes.** Per-provider adapters that go further than generic checks: Google's OAuth consent screen and scope classification, Microsoft publisher verification status, Slack's app directory rules, sandbox app creation where a provider offers test accounts.
- **Throughput.** Move generation to a background job with resumable progress instead of one 300 s request, pay for model quota, and cache research per domain.
