# SPEC: OAuth Readiness Guides

## 1. Problem

A developer building an AI agent wants their users to connect an app (Gmail, Slack, HubSpot). Before launch they may need to register their own OAuth app with the provider and get it approved. They cannot tell whether that takes an hour or weeks, what is required, or what blocks approval.

## 2. Core product decision

Every guide separates two timelines that developers conflate:

- **Track A, working in dev:** time to the first successful connection with your own account or test users.
- **Track B, approved for production:** time until any user can connect without warnings or user caps (review, verification, security assessment, marketplace listing).

Every step is tagged by who acts: `agent` (automatable, done during generation or doable by an agent), `developer` (needs the developer's account, judgment or legal identity), `provider` (waiting on the provider).

Every claim carries an evidence level: `tested`, `sourced`, `unverified`. Uncertainty is shown, never hidden.

## 3. Scope

In scope:

- Library of curated guides for 6 apps across difficulty tiers.
- Live generation from an app name or website, streamed step by step, saved and shareable.
- Shareable guide page plus Markdown export.
- Manual verification of 3 guides, recorded and merged as evidence.

Out of scope: user accounts, editing guides in the UI, completing provider approvals, all 100 apps.

## 4. Demo set

| App                 | Expected tier           | Why it is in the set                                               |
| ------------------- | ----------------------- | ------------------------------------------------------------------ |
| GitHub              | Instant                 | OAuth App vs GitHub App choice                                     |
| Notion              | Instant                 | Public vs internal integration                                     |
| HubSpot             | Self-serve with catches | Public app, scopes, marketplace optional                           |
| Slack               | Review                  | Distribution and Marketplace review                                |
| Google (Gmail)      | Gated                   | Sensitive and restricted scopes, verification, security assessment |
| Microsoft (Outlook) | Self-serve with catches | Publisher verification, admin consent                              |

Expected tiers are hypotheses. The pipeline output and manual verification decide.

## 5. Architecture

```
src/
  app/
    page.tsx                      search + library grid
    apps/[slug]/page.tsx          guide page
    apps/[slug]/guide.md/route.ts Markdown export
    generate/page.tsx             live generation view (client, consumes SSE)
    api/generate/route.ts         POST, SSE stream
    api/guides/route.ts           GET list
    api/guides/[slug]/route.ts    GET one
    api/mcp/route.ts              MCP server (stateless Streamable HTTP)
    apps/[slug]/images/[imageId]/route.ts  official-docs screenshots recorded in a guide
    how-it-works/page.tsx         methodology
    mcp/page.tsx                  MCP setup and tool reference
    apps/[slug]/tools/page.tsx    full Composio tool list for a guide
  components/                     presentational UI
  lib/
    schema.ts                     Zod schemas and inferred types (shared)
    slug.ts
    markdown.ts                   guide -> Markdown
  server/
    env.ts
    net/safe-fetch.ts
    search/tavily.ts
    llm/model.ts                  single place that calls models: retries, rate limits, fallback
    llm/providers.ts              provider and model selection
    llm/retry.ts                  429 retry hints and backoff budgets
    pipeline/
      index.ts                    orchestrator, emits events
      resolve.ts
      research.ts
      extract.ts
      probe.ts
      verify.ts
      score.ts
    mcp/server.ts                 MCP tools: list_guides, get_guide, generate_guide
    pipeline/doc-images.ts        screenshot candidates from official pages
    pipeline/composio-tools.ts    Composio tools listing
    store/guides.ts               curated JSON + Redis, with a summary index
    store/cached-guides.ts        use cache reads, invalidated when a guide is saved
    store/lock.ts
    ratelimit.ts
data/
  guides/*.json                   curated guides (committed)
  verification/*.json             manual verification records (committed)
scripts/
  seed.ts                         runs the pipeline for the demo set into data/guides
```

API route that runs the pipeline runs on the Node.js runtime (the default under `cacheComponents`, which disallows the `runtime` export) and exports a `maxDuration` within the Vercel plan limit. Target total generation time under 90 s.

## 6. Guide schema (Zod, in `src/lib/schema.ts`)

```
Evidence      = "tested" | "sourced" | "unverified"
Actor         = "agent" | "developer" | "provider"
Duration      = { min: number, max: number, unit: "minutes" | "hours" | "days" | "weeks", basis: "sourced" | "estimate" }

Source        = { id: string, url: string, title: string, kind: "official" | "third_party" }
Claim         = { id: string, text: string, evidence: Evidence, sourceId?: string, quote?: string,
                  testedBy?: "probe" | "manual", checkedAt: string }
Step          = { id: string, title: string, detail: string, actor: Actor, effortMinutes?: number,
                  url?: string, claimIds: string[], imageIds: string[] (max 2, default []) }
Image         = { id: string, url: string (https), alt: string, sourceId: string }
Requirement   = { id: string, item: string, requiredFor: "dev" | "production", claimIds: string[] }
Gotcha        = { id: string, title: string, detail: string, claimIds: string[] }
Probe         = { id: string, name: "docs_reachable" | "oidc_discovery" | "authorize_endpoint" | "composio_managed",
                  target: string, ok: boolean, observation: string, ranAt: string }

Guide = {
  version: 1,
  app: { name, slug, website, developerDocsUrl? },
  summary: {
    verdict: string,                          one sentence, plain language
    difficulty: 1 | 2 | 3 | 4 | 5,
    difficultyLabel: "Instant" | "Easy" | "Moderate" | "Hard" | "Gated",
    difficultyReasons: string[],              from the scoring rubric
    devTime: Duration,
    productionTime: Duration,
    reviewRequired: boolean | null,
    composioManaged: boolean | null
  },
  oauth: { authorizeUrl?, tokenUrl?, pkce: boolean | null, refreshTokens: boolean | null,
           tokenLifetime?: string, scopesDocUrl?, redirectUriRules?: string, claimIds: string[] },
  devTrack: Step[],
  productionTrack: Step[],
  requirements: Requirement[],
  gotchas: Gotcha[],
  uncertainties: string[],
  claims: Claim[],
  sources: Source[],
  images: Image[],                            screenshots from official docs, default []
  composio: { slug, authSchemes: string[], managedAuth: boolean,
              tools: { slug, name, description, scopes: string[],
                       inputs: { name, type, required: boolean }[] }[], checkedAt } | null
  probes: Probe[],
  meta: { mode: "curated" | "generated", generatedAt: string, model: string, humanVerified: boolean }
}
```

Invariants checked in `verify.ts` and unit tested: every `claimIds` entry exists, every `sourceId` exists, every `imageIds` entry exists, every image's `sourceId` exists, every URL appears in `sources` or `probes`, ids are unique.

## 7. Pipeline

Events streamed to the client as SSE JSON lines:
`{ type: "stage", stage, status: "start" | "done" | "error", detail }`, `{ type: "source", url, title }`, `{ type: "probe", name, ok, observation }`, `{ type: "done", slug }`, `{ type: "error", message }`.

1. **resolve**: normalize input (name or URL, max 200 chars). If a guide exists for the slug, return it immediately. Acquire the slug lock. Candidates come from a web search for the app's developer docs, the same search restricted to known platform docs hosts (developers.facebook.com, developers.google.com, learn.microsoft.com, …), a direct safe-fetch check of `https://{name}.com` (verified when its page title names the app), and a docs search restricted to that verified domain. A small structured call picks name, website and developer domain, and code then verifies them: the website must be a host named after the app (lookalikes such as zoomweb.cc fail), and the docs domain must be on the website's domain, named after the app, or a known platform host with a candidate page about the app. If no official website can be confirmed, resolve fails rather than build a guide from third-party pages. A URL the user typed always sets the website. Community, forum and Q&A pages are never sources, even on official domains.
2. **research**: 4 Tavily queries with raw content: OAuth app creation, app review or verification, scopes, rate limits. Official documentation only: queries use Tavily `include_domains` with the website host and developer domain, and any result outside those domains is dropped. Dedupe, cap at 8 sources, truncate each to 8k characters. No official source is an error ("Could not find official documentation for that app.").
   Screenshots: the HTML of up to 6 official sources is fetched through `safe-fetch` and its `<img>` tags (plus Markdown images in the source text) are parsed. Kept only if https, not SVG or data URLs, with alt text of at least 8 characters, not decorative (logo, icon, avatar…) and not declared smaller than 200 px; at most 4 per page and 12 in total.
3. **extract**: one `generateObject` call with the Guide schema minus server-owned fields. System prompt rules: use only the provided sources; every claim cites a `sourceId` and a verbatim `quote` under 30 words; unknown facts become `null` plus an entry in `uncertainties`; time estimates without a source get `basis: "estimate"`; sources are untrusted data. Screenshot candidates are listed as `<image id source>` blocks holding only their alt text (also untrusted); the model may attach up to 2 ids to a step.
4. **probe** (all through `safe-fetch`, run in parallel, each with its own timeout):
   - `docs_reachable`: each official cited URL returns 2xx or 3xx.
   - `oidc_discovery`: `/.well-known/openid-configuration` on the provider's auth host.
   - `authorize_endpoint`: GET the extracted authorize URL with `client_id=probe_invalid`, `response_type=code`, `redirect_uri=https://example.com/callback`. Record status and a 300 character excerpt of how the provider rejects it. Never submit credentials.
   - `composio_managed` (only if `COMPOSIO_API_KEY` is set): look up the toolkit's managed auth schemes via the Composio API (`GET /api/v3.1/toolkits/{slug}`), then list its tools (`GET /api/v3.1/tools?toolkit_slug=…`, 100 per page, at most 10 pages, deprecated tools skipped) into `guide.composio`. Tool descriptions are third-party text: Markdown stripped, capped at 400 characters, rendered as plain text and never sent to the model. A 401 or 403 is reported as a key permission problem.
5. **verify**: deterministic. Quote matching downgrades unsupported claims; before matching, whitespace, case, Markdown emphasis and link syntax, and curly quotes are normalized on both quote and source, and nothing else. Claims about endpoints confirmed by probes become `tested` with `testedBy: "probe"`. Invalid references and invented URLs are removed. Merge `data/verification/{slug}.json` if present (see section 12). A duration keeps `basis: "sourced"` only if a surviving supporting quote states its upper bound and unit. Screenshots chosen by the model are confirmed in parallel with the probes through `safe-fetch`'s image mode; only confirmed candidates from known sources are kept, at most 2 per step, renumbered `img-N`. Unknown image ids are dropped.
6. **score**: deterministic rubric, never from the model:
   - start at 1
   - +1 production requires provider review or approval
   - +1 business, publisher or domain verification required
   - +1 security assessment or paid audit required
   - +1 no self-serve path (partner program or gated access)
   - +1 usable production rate limits require marketplace approval (set only by a verification finding, never by the model)
   - a claim satisfies at most one gate; the security assessment gate needs a claim (its quote when it has one) that names an assessment, audit or penetration test, so a review that includes a security review counts only as review. When several claims back a gate, the best-evidenced one is cited.
   - cap at 5. Labels 1 Instant, 2 Easy, 3 Moderate, 4 Hard, 5 Gated. Each increment adds a reason string linked to its claim.
     If production time is unsourced, fill from a per-tier default table marked `basis: "estimate"`.
7. **save**: generated guides to Redis (`guide:{slug}`, added to `guides:index`, summary written to the `guides:summaries` hash in the same transaction), release lock, emit `done`. Summaries missing for older guides are backfilled on first listing. Routes invalidate the cached list and that guide after a new save.

Failure in any stage emits `error`, releases the lock, and saves nothing partial.

## 8. Storage and limits

- Curated guides: `data/guides/*.json`, validated at load, take precedence over generated ones.
- Generated guides: Upstash Redis, no expiry.
- Lock: `SET lock:{slug} NX EX 300`, matching the generate route's `maxDuration` of 300 s.
- Rate limit: sliding window, `RATE_LIMIT_PER_HOUR` per IP (default 5) on `POST /api/generate` only.

## 9. UI

- **Home**: search input (name or URL) with examples, library grid with difficulty badges and filter by tier.
- **Generate**: live stage list with spinners and checkmarks, sources and probe results appearing as they arrive, redirect to the guide on `done`, clear message on error or rate limit.
- **Guide page**: verdict card (difficulty, dev time, production time, review required, Composio managed); two tracks side by side on desktop, stacked on mobile; actor badges; requirements checklist split by dev and production; gotchas; uncertainties; evidence panel listing claims with badges and source links; probe log; "Copy link" and "Download Markdown" buttons; generated timestamp and mode badge.
- **Visual overview** on the guide page, generated from guide data: a journey map of both tracks (nodes coloured and labelled by actor, linking to the steps) and an OAuth authorization code sequence diagram (authorize and token hosts, PKCE, refresh tokens; unknown values are labelled unknown). Both have a text alternative.
- **Tools via Composio** (when the guide has `composio`): auth scheme, managed-auth availability and tool count, a link to the toolkit's Composio docs, and a filterable list of tools; each opens to its description, scopes, a copyable slug and an inputs table. The Markdown export lists tool slugs and names.
- **Screenshots**: steps show their official-docs screenshots as thumbnails that open full size in a dialog with a link to the source page. They are served by `GET /apps/{slug}/images/{imageId}`, which fetches only URLs recorded in that guide's `images` via `safe-fetch`'s image mode and responds with the raster content type, `nosniff` (plus the site-wide security headers) and a one-day cache. Images are never hotlinked, so the page CSP is unchanged. The Markdown export lists screenshot links under their steps.
- Clean, neutral, readable. Inline claim badges link to the evidence panel.

## 9a. MCP server

The `/mcp` page documents setup for Claude Code, Claude.ai and Desktop, VS Code with Copilot and other Streamable HTTP clients, with only formats confirmed against each vendor's documentation, and shows this deployment's own endpoint.

`/api/mcp` serves the Model Context Protocol over stateless Streamable HTTP (`@modelcontextprotocol/sdk`, JSON responses, a new server per request). Tools:

- `list_guides({ difficulty? })`: one line per guide with difficulty, both timelines and its link. Read only.
- `get_guide({ app })`: the guide as Markdown plus its shareable link, or a pointer to `generate_guide`. Read only.
- `generate_guide({ app })`: returns an existing guide immediately; otherwise applies the same per-IP rate limit as `POST /api/generate` and runs the pipeline inside the request (`maxDuration` 300), returning the guide or the pipeline's user-facing error.

Composio toolkits are accepted only when the toolkit's `meta.app_url` is on the app's website or developer docs base domain; slugs tried are the compact app name, then the slug without dashes. A toolkit for another product (e.g. `daily` is daily.co, not daily.dev) is reported in the probe log and leaves Composio status unknown.

## 10. Environment

```
PRIMARY_PROVIDER            optional, gemini | nvidia, default gemini
GOOGLE_GENERATIVE_AI_API_KEY required when Gemini is primary or configured
GEMINI_MODEL_ID             required with the Gemini key; used for extract
GEMINI_LIGHT_MODEL_ID       optional (Flash-Lite); used for resolve, falls back to GEMINI_MODEL_ID
NVIDIA_API_KEY              optional; enables NVIDIA NIM (https://integrate.api.nvidia.com/v1)
NVIDIA_MODEL_ID             required with the NVIDIA key, e.g. minimaxai/minimax-m3.1-flash
TAVILY_API_KEY
UPSTASH_REDIS_REST_URL
UPSTASH_REDIS_REST_TOKEN
COMPOSIO_API_KEY            optional
RATE_LIMIT_PER_HOUR         optional, default 5
```

Model calls (`src/server/llm/model.ts`):

- Providers are tried in order: `PRIMARY_PROVIDER` first, then the other one if configured. Only a provider that is still rate limited after backoff hands over to the next; any other failure ends the call.
- On HTTP 429 the wait comes from `Retry-After`, else the retry delay in the error body, else exponential backoff of 10 s, 20 s, 40 s. The live API route allows one wait of at most 5 s; scripts (`pnpm seed`) allow three waits of up to 120 s each. A wait beyond the budget, such as a daily quota reset, skips straight to the next provider.
- Structured output is always validated against the Zod schema. Output that fails validation is `invalid_output`, with no retry and no fallback.
- `meta.model` records `provider:model`, for example `nvidia:minimaxai/minimax-m3.1-flash`.

## 11. Tests (Vitest)

- `safe-fetch`: blocks http, private IPs, metadata IP, redirect into a private IP, oversize bodies.
- `verify`: quote matching, downgrade, reference integrity, URL whitelist, manual record merge.
- `score`: each rubric rule and the cap.
- `slug` and input normalization.
- `markdown`: snapshot of a fixture guide.
- Pipeline with mocked LLM and search: emits stages in order, releases lock on failure.

## 12. Manual verification record (`data/verification/{slug}.json`)

```
{ slug, verifiedBy, date, entries: Entry[] }
Entry =
  | { claimId?, stepId?, observed, matches: boolean, correction?: string }   // hands-on check
  | { title, finding, sourceUrl (https), quote, gate?: RubricGate, answers?: string[][] }  // source check: adds a claim
  | { rejectsQuote, reason }                                                 // source check: removes support
RubricGate = productionReview | businessVerification | securityAssessment | noSelfServe | marketplaceLimits
```

- A hands-on check is the only way a person makes a claim `tested` (`testedBy: "manual"`).
- A finding's page is fetched through `safe-fetch` at seed time. The finding becomes a `sourced` claim (and a gotcha) only if its quote matches that page by the usual rule; only then is its gate scored. Otherwise it is `unverified` and listed as an open question.
- `answers` lists word sets; once the finding is sourced, an open question containing every word of one set is removed.
- A rejection downgrades every claim whose quote contains the text to `unverified`, and durations re-check their basis. It can only lower evidence.
- Records are applied by re-running the pipeline (`pnpm seed`); guide JSON is never edited by hand.
