# Verification

What was checked against real sources, what the pipeline got wrong, how it was corrected, and what could not be verified. Dates are 2026-12-05.

## Method

There are two kinds of check, and the difference matters because the evidence levels mean exactly what they say.

- **Source check.** A person reads the official page behind a claim, or finds an official page the pipeline missed. Recorded as a _finding_ (a claim, its official URL, a verbatim quote and optionally a rubric gate) or a _rejection_ (a quote that does not support what the pipeline used it for, with the reason).
- **Hands-on check.** A person performs a setup step on a real account and records what happened. Recorded against a claim or step. This is the only route to `tested` by a person.

Records live in `data/verification/{slug}.json` and are applied by the pipeline, in code, on the next `pnpm seed`. Guide JSON is never edited by hand. The rules:

- A finding becomes `sourced` only if its quote is found, after whitespace and case normalization, in the official page as fetched through `safe-fetch` at seed time. Otherwise it stays `unverified` and its gate is not scored. The quote is not trusted because a person wrote it.
- A rejection can only lower evidence: claims whose quote contains the rejected text become `unverified`, and a duration that rested on them falls back to the rubric estimate.
- Findings appear on the guide as gotchas, linked to their claim, so the reader sees what was checked.

## Results

| App                | Check                     | Before                                            | After                                          |
| ------------------ | ------------------------- | ------------------------------------------------- | ---------------------------------------------- |
| Slack              | Source check              | Instant (1). No review. 4 of 12 claims sourced    | Hard (4). Marketplace rate-limit gate, sourced |
| Google (Gmail)     | Source check              | Moderate (3). Production "2–7 days, from sources" | Hard (4). Production "2–6 weeks, estimate"     |
| Attio (generated)  | Data review               | Production "604800 minutes, from sources"         | Rule added; affects every guide (see below)    |
| GitHub, Notion     | Hands-on                  | Not yet done                                      | Not yet done                                   |
| Google Cloud setup | Hands-on (consent screen) | Not yet done                                      | Not yet done                                   |

### Slack: Marketplace approval decides usable rate limits

**What the pipeline said.** Instant: an OAuth app works self-serve and can be distributed without review. Narrowly true, and misleading for anyone building an agent.

**What the official source says.** Slack's changelog of May 29, 2025 ([Rate limit changes for non-Marketplace apps](https://docs.slack.dev/changelog/2025/05/29/rate-limit-changes-for-non-marketplace-apps)):

> The new rate limits will be updated to allow 1 request per minute and will return a maximum of 15 objects per request.

> This rate limit reduction will apply only to applications that are commercially distributed outside of the Marketplace

The page also says the limits will not apply to existing installations of unlisted apps, and was updated to clarify that existing internal customer-built apps are treated separately. So the claim is narrower than "every non-Marketplace app": it affects **new** commercially distributed, unlisted apps and new installations of them.

**Correction.** Two findings, both quote-matched against the fetched page. The first sets a new rubric gate, _usable production rate limits require marketplace approval_. Slack's guide now carries both as gotchas.

**Result after re-seeding.** Hard (4), with three reasons: production review (claim c-7), security assessment (claim c-7), Marketplace rate limits (the finding). Claim c-7 is sourced and accurate: "before an app can be published on the Marketplace, we perform a security review and analyze the scopes…". But it is one process counted under two gates. That is how the rubric works today, and it overstates Slack somewhat: Marketplace review includes a security review, not a separate paid audit. I left the score as the rules produce it instead of tuning it by hand, and recorded this as a rubric limitation below.

**Not verified.** The limits were not observed hands-on (no rate-limited app was run against a workspace). How long Marketplace review takes is not stated in the sources checked, so the production time stays an estimate.

### Google (Gmail): verification and the security assessment, not Marketplace review

**What the pipeline said.** Moderate, production "2–7 days" marked _from sources_. Whether brand or domain verification is needed was listed as an open question.

**What was wrong.** The "2–7 days" came from the quote "App review typically takes several days." on `developers.google.com/workspace/marketplace/about-app-review`. That page is about Google Workspace Marketplace listing review, not OAuth app verification. The number also was not in the quote: the model turned "several days" into 2–7.

**What the official source says.** Google Cloud Platform Console Help, [Verification requirements](https://support.google.com/cloud/answer/13464321):

> Apps requesting access to sensitive or restricted scopes must complete the following requirements in addition to Brand Verification Requirements

> Apps requesting access to restricted scopes must meet the additional requirement of secure data handling by submitting to an annual security assessment

**Correction.** Two findings (brand verification, gate _business verification_; annual security assessment, gate _security assessment_) and one rejection of the Marketplace quote, with the reason above.

**Result after re-seeding.** Hard (4): provider review, brand verification and the security assessment, each linked to a sourced claim. Production time is now "2–6 weeks, estimate": the rubric default for Hard, labelled as an estimate, because no page checked states how long verification or the assessment takes.

**Nuance kept.** The Gmail scopes page, already cited by the guide, says the assessment applies "if you store restricted scope data on servers (or transmit)". An app that keeps Gmail data on the user's device may not need it. The guide carries that quote.

**Not verified.**

- How long brand verification, scope verification and the security assessment take. Commonly reported as weeks, but no official page checked states it, so it is not claimed.
- That a specific Gmail scope (for example `gmail.readonly`) is classified as restricted. This was not quote-matched in this round.
- Nothing was submitted to Google.

### Attio and every other guide: durations a quote does not state

Attio's docs say publishing review "can take up to 1 week". The model wrote 604800 (the number of seconds in a week) as minutes, and the guide showed "604800 minutes, from sources". The pipeline accepted it because a supporting claim existed, without checking the number.

**Correction (in code, for every guide).** A duration is now `sourced` only if a supporting quote that survived verification states its upper bound and its unit, as a digit or a number word. Otherwise it is an estimate. This would also have caught Gmail's "2–7 days" from "several days". Durations are also displayed in a readable unit, and a zero duration shows as "Not estimated" instead of "0 minutes". Generated guides saved before this rule keep their stored values until they are regenerated.

## Corrections found while building

These were found by running the pipeline against apps and comparing its output with the vendors' own sites. Each is fixed in code and covered by tests (`tests/server/pipeline/resolve.test.ts`, `probe.test.ts`).

- **Wrong company resolved.** "WhatsApp" resolved to `gurusup.com` and "Zoom" to `zoomweb.cc`, because both ranked well in search. Resolve now verifies in code that the website is named after the app, checks the app's own domain directly, and accepts platform docs (WhatsApp on `developers.facebook.com`) only when the page is about the app.
- **Forums counted as official.** Community and Q&A pages on vendor domains were treated as official documentation. They are now excluded.
- **Wrong Composio toolkit.** daily.dev was matched to Composio's `daily` toolkit, which is for daily.co. A toolkit now counts only if its site is on the app's own domain.

## What this taught us about the pipeline

1. **Timing claims get misattributed.** The model attaches durations to the nearest review it can find, even when that review is a different process. The duration rule above is the fix: no number without a quote that states it.
2. **Search finds the main docs and misses changelogs.** Slack's rate-limit change lives in a changelog, outside the OAuth guide pages research targets. Production-impacting changes need their own query (changelogs, terms, rate-limit pages), or a person who knows to look.
3. **Gates are too coarse.** One Marketplace review can satisfy both "review" and "security assessment" (Slack), and Google's brand verification is filed under business verification. The rubric needs gates tied to distinct processes, or a rule that one claim cannot satisfy two gates.
4. **Open questions are not reconciled with findings.** After the Gmail findings, the model's own open question still says brand verification "is not stated". Open questions should be cleared when a sourced finding answers them.
5. **Source checks scale; hands-on checks do not.** Both corrections here came from reading official pages, which an agent could do with better research. The hands-on checks below are what only a person with accounts can add.

## Pending: hands-on checks

Not yet done. When done, they are added to the same records and become `tested` on the next seed.

- **GitHub:** create an OAuth App on a free account; time each step; compare with the guide's dev track.
- **Notion:** create a public integration; note any review or approval step.
- **Google Cloud:** configure the OAuth consent screen in Testing mode, add a Gmail scope, and record what the console says about scope classification, verification, the security assessment and domain verification.
