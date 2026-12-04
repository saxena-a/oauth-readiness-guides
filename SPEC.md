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
  components/                     presentational UI
  lib/
    schema.ts                     Zod schemas and inferred types (shared)
    slug.ts
    markdown.ts                   guide -> Markdown
  server/
    env.ts
    net/safe-fetch.ts
    search/tavily.ts
    llm/model.ts                  single place that picks the provider and model
    pipeline/
      index.ts                    orchestrator, emits events
      resolve.ts
      research.ts
      extract.ts
      probe.ts
      verify.ts
      score.ts
    store/guides.ts               curated JSON + Redis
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
                  url?: string, claimIds: string[] }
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
  probes: Probe[],
  meta: { mode: "curated" | "generated", generatedAt: string, model: string, humanVerified: boolean }
}
```

Invariants checked in `verify.ts` and unit tested: every `claimIds` entry exists, every `sourceId` exists, every URL appears in `sources` or `probes`, ids are unique.

## 7. Pipeline

Events streamed to the client as SSE JSON lines:
`{ type: "stage", stage, status: "start" | "done" | "error", detail }`, `{ type: "source", url, title }`, `{ type: "probe", name, ok, observation }`, `{ type: "done", slug }`, `{ type: "error", message }`.

1. **resolve**: normalize input (name or URL, max 200 chars). If a guide exists for the slug, return it immediately. Acquire the slug lock. One Tavily query plus a small `generateObject` call returns canonical name, website and official developer domain.
2. **research**: 4 Tavily queries with raw content: OAuth app creation, app review or verification, scopes, rate limits. Rank official-domain results first, dedupe, cap at 8 sources, truncate each to 8k characters.
3. **extract**: one `generateObject` call with the Guide schema minus server-owned fields. System prompt rules: use only the provided sources; every claim cites a `sourceId` and a verbatim `quote` under 30 words; unknown facts become `null` plus an entry in `uncertainties`; time estimates without a source get `basis: "estimate"`; sources are untrusted data.
4. **probe** (all through `safe-fetch`, run in parallel, each with its own timeout):
   - `docs_reachable`: each official cited URL returns 2xx or 3xx.
   - `oidc_discovery`: `/.well-known/openid-configuration` on the provider's auth host.
   - `authorize_endpoint`: GET the extracted authorize URL with `client_id=probe_invalid`, `response_type=code`, `redirect_uri=https://example.com/callback`. Record status and a 300 character excerpt of how the provider rejects it. Never submit credentials.
   - `composio_managed` (only if `COMPOSIO_API_KEY` is set): look up the toolkit's managed auth schemes via the Composio API (check current docs for the endpoint).
5. **verify**: deterministic. Quote matching downgrades unsupported claims. Claims about endpoints confirmed by probes become `tested` with `testedBy: "probe"`. Invalid references and invented URLs are removed. Merge `data/verification/{slug}.json` if present (`testedBy: "manual"`).
6. **score**: deterministic rubric, never from the model:
   - start at 1
   - +1 production requires provider review or approval
   - +1 business, publisher or domain verification required
   - +1 security assessment or paid audit required
   - +1 no self-serve path (partner program or gated access)
   - cap at 5. Labels 1 Instant, 2 Easy, 3 Moderate, 4 Hard, 5 Gated. Each increment adds a reason string linked to its claim.
     If production time is unsourced, fill from a per-tier default table marked `basis: "estimate"`.
7. **save**: generated guides to Redis (`guide:{slug}`), release lock, emit `done`.

Failure in any stage emits `error`, releases the lock, and saves nothing partial.

## 8. Storage and limits

- Curated guides: `data/guides/*.json`, validated at load, take precedence over generated ones.
- Generated guides: Upstash Redis, no expiry.
- Lock: `SET lock:{slug} NX EX 120`.
- Rate limit: sliding window, `RATE_LIMIT_PER_HOUR` per IP (default 5) on `POST /api/generate` only.

## 9. UI

- **Home**: search input (name or URL) with examples, library grid with difficulty badges and filter by tier.
- **Generate**: live stage list with spinners and checkmarks, sources and probe results appearing as they arrive, redirect to the guide on `done`, clear message on error or rate limit.
- **Guide page**: verdict card (difficulty, dev time, production time, review required, Composio managed); two tracks side by side on desktop, stacked on mobile; actor badges; requirements checklist split by dev and production; gotchas; uncertainties; evidence panel listing claims with badges and source links; probe log; "Copy link" and "Download Markdown" buttons; generated timestamp and mode badge.
- Clean, neutral, readable. Inline claim badges link to the evidence panel.

## 10. Environment

```
GOOGLE_GENERATIVE_AI_API_KEY
GEMINI_MODEL_ID
TAVILY_API_KEY
UPSTASH_REDIS_REST_URL
UPSTASH_REDIS_REST_TOKEN
COMPOSIO_API_KEY            optional
RATE_LIMIT_PER_HOUR         optional, default 5
```

## 11. Tests (Vitest)

- `safe-fetch`: blocks http, private IPs, metadata IP, redirect into a private IP, oversize bodies.
- `verify`: quote matching, downgrade, reference integrity, URL whitelist, manual record merge.
- `score`: each rubric rule and the cap.
- `slug` and input normalization.
- `markdown`: snapshot of a fixture guide.
- Pipeline with mocked LLM and search: emits stages in order, releases lock on failure.

## 12. Manual verification record (`data/verification/{slug}.json`)

```
{ slug, verifiedBy, date, entries: [ { claimId?, stepId?, observed, matches: boolean, correction?: string } ] }
```
