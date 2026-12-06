# Verification

How the six curated guides were checked against official sources, what the pipeline got wrong, how that was corrected, and what was not verified. Dates are 2026-12-05 and 2026-12-06.

## Method

Verification is source-based. A person reads the official pages behind a guide's key claims (production track, review or verification requirements, durations) and writes a record in `data/verification/{slug}.json` with two kinds of entry:

- **Finding:** a claim, the official page it comes from, a verbatim quote, and optionally the rubric gate it supports and the open questions it answers.
- **Rejection:** a quote the pipeline used for something it does not support, with the reason.

Records are applied by the pipeline, in code, on the next `pnpm seed`. Guide JSON is never edited by hand. The rules:

- A finding's page is fetched through `safe-fetch` at seed time. The finding becomes `sourced` only if its quote is on that page after normalization. Otherwise it stays `unverified`, its gate is not scored and it is listed as an open question. A quote is not trusted because a person wrote it.
- A sourced finding removes the open questions it is recorded as answering.
- A rejection can only lower evidence. Matching claims become `unverified`, stop supporting any rubric gate, and a duration that rested on them falls back to the rubric estimate.
- Findings appear on the guide as gotchas, linked to their claim.

`tested` comes only from live probes (public endpoints that respond as described) or from hands-on records of a person performing a setup step. This submission has no hands-on records: no OAuth app was registered, no review submitted and no consent completed on a real account. Every `tested` claim in the guides comes from a probe.

## Rules changed in code

These apply to every guide, curated and generated, and are covered by tests.

- **One claim, one gate.** A claim can raise difficulty once. Slack's Marketplace review had been counted as both "review" and "security assessment".
- **A gate's claim must name the requirement.** The security assessment gate needs a claim whose own words (its quote when it has one) name an assessment, audit or penetration test, so a review that includes a security review counts only as review. The review gate needs a claim that mentions review, approval, certification or verification, and the verification gate one that mentions verification. In one Notion run the model had linked the review gate to a sentence about the `Retry-After` header.
- **Best evidence is cited.** When several claims back a gate, a sourced or tested claim is cited before an unverified one.
- **Durations must be stated.** A duration is `sourced` only if a surviving supporting quote states its upper bound and unit. Attio's "604800 minutes, from sources" (the number of seconds in a week, from "up to 1 week") and Gmail's "2–7 days" (from "several days") both fail this rule.
- **Quote normalization.** Before matching, whitespace, case, Markdown emphasis and link syntax, and curly quotes are normalized on both quote and source. Nothing else: a changed word still fails.

## Results

| App            | Before                                                                   | After                                                                                       |
| -------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------- |
| GitHub         | Instant (1). 1 tested, 13 sourced, 2 unverified                          | Instant (1). 1 tested, 30 sourced, 2 unverified. Two optional-path claims rejected          |
| Slack          | Hard (4). Review counted twice (review and security assessment, c-7)     | Moderate (3). Review (c-12) and Marketplace rate limits (finding). 14 sourced, 1 unverified |
| Google (Gmail) | Hard (4). Review, brand verification, annual security assessment         | Record updated; guide not re-seeded in this round                                           |
| Notion         | Instant (1). 5 sourced, 9 unverified                                     | Record written; guide not re-seeded                                                         |
| HubSpot        | Moderate (3). Review (c-11), domain verification (c-9)                   | Record written; guide not re-seeded                                                         |
| Outlook        | Moderate (3). Marketplace certification; production "1–4 weeks, sourced" | Record written; guide not re-seeded                                                         |

**Re-seeding was incomplete.** GitHub and Slack were re-seeded under the final rules with NVIDIA NIM (`minimaxai/minimax-m3.1-flash`). For the other four, every attempt over about two hours failed: NIM held requests far past their timeout (a 5-token test request took 605 s), and the Gemini fallback had used up its daily quota. Their committed guides are from the previous round. Their records are written, and every finding's quote was checked against the live page, but a guide applies its record only when `pnpm seed` next succeeds for it. The expected effect is described per app.

### GitHub

**Findings (all quote-matched):**

- New organizations restrict OAuth apps by default, and an unapproved app has no API access to the organization's private resources ([OAuth app access restrictions](https://docs.github.com/en/organizations/managing-oauth-access-to-your-organizations-data/about-oauth-app-access-restrictions)). This is approval by the customer's organization, not a GitHub review, so it sets no gate.
- From January 5, 2027, newly registered OAuth apps on GitHub.com support only expiring user access tokens ([Creating an OAuth app](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/creating-an-oauth-app)).
- Publisher verification is needed only for paid Marketplace plans or a Marketplace badge ([Publisher verification](https://docs.github.com/en/apps/github-marketplace/github-marketplace-overview/applying-for-publisher-verification-for-your-organization)).

**Rejections.** In this round's first run the model scored Moderate from two optional Marketplace paths: listing verification ("you must request verification for the app listing") and the paid-plan verified-publisher rule. Both are rejected. GitHub presents listing as a way to share a finished app, and none of the OAuth app pages checked requires one. Result: Instant.

**Not verified:** no OAuth app was registered and no organization approval was requested.

### Slack

**Findings:** since May 29, 2025, new commercially distributed apps outside the Slack Marketplace, and new installations of them, get `conversations.history` and `conversations.replies` at 1 request per minute and 15 objects per request; existing installations of unlisted apps keep their limits ([changelog](https://docs.slack.dev/changelog/2025/05/29/rate-limit-changes-for-non-marketplace-apps)). This sets the gate "usable production rate limits require marketplace approval".

**Result:** Moderate (3). Before the rubric fix, Slack was Hard because one sentence about Marketplace review (Slack performs "a security review") counted as both review and security assessment. It now counts once, and the guide notes that the security assessment gate was not scored.

**Not verified:** the reduced limits were not observed on a running app, and Marketplace review time is not stated in the sources checked, so production time is an estimate.

### Google (Gmail)

**Findings:** apps requesting sensitive or restricted scopes must complete brand verification, and restricted scopes require an annual security assessment ([Verification requirements](https://support.google.com/cloud/answer/13464321)). The brand verification finding is now also recorded as answering the open question about business or brand verification.

**Rejection:** "App review typically takes several days" describes Google Workspace Marketplace listing review, not OAuth verification.

**Current guide** (previous round, records applied): Hard (4); production "2–6 weeks, estimate". The open question about brand verification is still shown, because the guide has not been re-seeded since `answers` was added.

**Not verified:** how long brand verification, scope verification and the security assessment take (no official page checked states it), and that a specific Gmail scope is restricted. The Gmail scopes page says the assessment applies "if you store restricted scope data on servers (or transmit)", so an app that keeps data on the user's device may not need it.

### Notion

**Findings (quote-matched against [Public integrations](https://developers.notion.com/guides/connections-and-tokens/public-integrations/overview)):**

- "You can create and use a public connection without listing it." No Notion review stands between development and production.
- Marketplace listing is optional, and a listed public connection must pass a Notion security review first.
- Installation scope is fixed at creation, so a workspace-limited integration must be recreated to go public.

**Expected after re-seed:** Instant, with the open question about whether Notion reviews public integrations removed.

**Not verified:** no public integration was created.

### HubSpot

**Findings:**

- Until the HubSpot Ecosystem Quality team has verified an app, installers see an unverified-app warning and must type "I accept the risk" ([public apps overview](https://developers.hubspot.com/docs/apps/legacy-apps/public-apps/overview)). This supports the review gate. In this round's first run it failed to match because research held that page in a different text form; findings are now matched against the page fetched for the record.
- After a listing is submitted, HubSpot completes an initial review within 10 business days, and the whole review and feedback process should take no more than 60 days from when feedback is shared ([listing requirements](https://developers.hubspot.com/docs/apps/developer-platform/list-apps/listing-your-app/app-marketplace-listing-requirements)).

**Expected after re-seed:** the review gate backed by the finding; domain verification still from the guide's own sourced claim about the unverified-domain banner.

**Not verified:** no app was submitted. Whether unlisted apps have an install cap was not found on the pages checked.

### Microsoft (Outlook)

**What was wrong.** The production track was Microsoft Marketplace certification, and "1–4 weeks, sourced" came from the Microsoft 365 app publishing checklist, which begins "Before submitting your Microsoft 365 app for review". That is Marketplace review of Office add-ins and similar apps, not OAuth access to Outlook mail.

**Findings** ([Publisher verification](https://learn.microsoft.com/en-us/entra/identity-platform/publisher-verification-overview)):

- "Beginning November 2020, if risk-based step-up consent is enabled, users can't consent to most newly registered multitenant apps that aren't publisher verified." Gate: verification.
- Publisher verification requires a Partner One ID for a Microsoft AI Cloud Partner Program account that has completed verification.

**Rejections:** the four-week checklist duration, Marketplace offer certification, and Marketplace offer eligibility criteria. None of the identity platform pages checked requires a Marketplace offer for OAuth with Outlook mail.

**Expected after re-seed:** Easy (2) from publisher verification, with production time an estimate.

**Not verified:** no app was registered or publisher-verified, and tenant admin-consent behaviour was not observed.

## Corrections found while building

Found by running the pipeline against apps and comparing its output with the vendors' own sites. Each is fixed in code and covered by tests (`tests/server/pipeline/resolve.test.ts`, `probe.test.ts`).

- **Wrong company resolved.** "WhatsApp" resolved to `gurusup.com` and "Zoom" to `zoomweb.cc`. Resolve now verifies in code that the website is named after the app, checks the app's own domain directly, and accepts platform docs only when the page is about the app.
- **Forums counted as official.** Community and Q&A pages on vendor domains are now excluded.
- **Wrong Composio toolkit.** daily.dev was matched to Composio's `daily` toolkit, which is for daily.co. A toolkit now counts only if its site is on the app's own domain.

## What this taught us about the pipeline

1. **Timing claims get misattributed.** Gmail and Outlook both took a Marketplace listing duration as the OAuth production time. Durations now need a quote that states them.
2. **Optional paths read as requirements.** Models scored Marketplace listing and paid-plan rules as gates for GitHub and Outlook. The rubric cannot tell "required" from "required if you choose to list"; rejections handle it per app today.
3. **Search finds main docs and misses changelogs.** Slack's rate-limit change lives in a changelog, outside the OAuth pages research targets.
4. **Models link the wrong claims.** Gates citing unrelated sentences, and one process counted twice, are now caught in code instead of trusted.
5. **Provider reliability limits re-verification.** Applying a record needs a full pipeline run, so a slow or exhausted model provider blocks it.
