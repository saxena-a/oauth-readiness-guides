import {
  ACTOR_LABELS,
  EVIDENCE_LABELS,
  formatBasis,
  formatDuration,
  formatTimestamp,
  formatTriState,
  PROBE_LABELS,
} from "./format";
import type { Claim, Guide, Step } from "./schema";

export function guideToMarkdown(guide: Guide): string {
  const sections = [
    `# ${text(guide.app.name)} OAuth readiness guide`,
    `> ${text(guide.summary.verdict)}`,
    summaryTable(guide),
    list("Why this difficulty", guide.summary.difficultyReasons.map(text)),
    oauthSection(guide),
    steps("Track A: working in dev", guide.devTrack, guide),
    steps("Track B: approved for production", guide.productionTrack, guide),
    requirements(guide),
    list(
      "Gotchas",
      guide.gotchas.map(
        (gotcha) => `**${text(gotcha.title)}**: ${text(gotcha.detail)}${refs(gotcha.claimIds)}`,
      ),
    ),
    list("Uncertainties", guide.uncertainties.map(text)),
    composioTools(guide),
    list(
      "Evidence",
      guide.claims.map((claim) => evidence(claim, guide)),
    ),
    list(
      "Sources",
      guide.sources.map(
        (source) =>
          `${source.id}: ${link(source.title, source.url)} (${source.kind === "official" ? "official" : "third party"})`,
      ),
    ),
    list(
      "Probes",
      guide.probes.map(
        (probe) =>
          `${probe.ok ? "Passed" : "Failed"}: ${PROBE_LABELS[probe.name]}, ${probe.target}. ${text(probe.observation)} (${formatTimestamp(probe.ranAt)})`,
      ),
    ),
    footer(guide),
  ];
  return `${sections.filter((section) => section !== "").join("\n\n")}\n`;
}

function summaryTable(guide: Guide): string {
  const { summary } = guide;
  const rows: [string, string][] = [
    ["Difficulty", `${summary.difficulty} of 5, ${summary.difficultyLabel}`],
    ["Working in dev", `${formatDuration(summary.devTime)} (${formatBasis(summary.devTime)})`],
    [
      "Approved for production",
      `${formatDuration(summary.productionTime)} (${formatBasis(summary.productionTime)})`,
    ],
    ["Review required", formatTriState(summary.reviewRequired)],
    ["Composio managed", formatTriState(summary.composioManaged)],
  ];
  return [
    "| | |",
    "| --- | --- |",
    ...rows.map(([label, value]) => `| ${label} | ${cell(value)} |`),
  ].join("\n");
}

function oauthSection(guide: Guide): string {
  const { oauth } = guide;
  const rows = [
    oauth.authorizeUrl && `Authorize URL: ${oauth.authorizeUrl}`,
    oauth.tokenUrl && `Token URL: ${oauth.tokenUrl}`,
    `PKCE: ${formatTriState(oauth.pkce)}`,
    `Refresh tokens: ${formatTriState(oauth.refreshTokens)}`,
    oauth.tokenLifetime && `Token lifetime: ${text(oauth.tokenLifetime)}`,
    oauth.scopesDocUrl && `Scopes: ${oauth.scopesDocUrl}`,
    oauth.redirectUriRules && `Redirect URIs: ${text(oauth.redirectUriRules)}`,
  ].filter((row): row is string => typeof row === "string" && row !== "");
  return `${list("OAuth details", rows)}${oauth.claimIds.length > 0 ? `\n\nSupported by${refs(oauth.claimIds)}` : ""}`;
}

function steps(title: string, track: readonly Step[], guide: Guide): string {
  if (track.length === 0) return `## ${title}\n\nNo steps.`;
  const items = track.map((step, index) => {
    const meta = [
      ACTOR_LABELS[step.actor],
      step.effortMinutes === undefined ? null : `about ${step.effortMinutes} min`,
    ]
      .filter((part) => part !== null)
      .join(", ");
    const docLink = step.url === undefined ? "" : ` ${step.url}`;
    const shots = step.imageIds.flatMap((imageId) => {
      const image = guide.images.find((candidate) => candidate.id === imageId);
      return image === undefined ? [] : [`\n   - Screenshot: ${link(image.alt, image.url)}`];
    });
    return `${index + 1}. **${text(step.title)}** (${meta}): ${text(step.detail)}${docLink}${refs(step.claimIds)}${shots.join("")}`;
  });
  return `## ${title}\n\n${items.join("\n")}`;
}

function requirements(guide: Guide): string {
  const forTrack = (requiredFor: "dev" | "production") =>
    guide.requirements
      .filter((requirement) => requirement.requiredFor === requiredFor)
      .map((requirement) => `- [ ] ${text(requirement.item)}${refs(requirement.claimIds)}`);
  const dev = forTrack("dev");
  const production = forTrack("production");
  if (dev.length === 0 && production.length === 0) return "";
  return [
    "## Requirements",
    dev.length > 0 ? `### Dev\n\n${dev.join("\n")}` : "",
    production.length > 0 ? `### Production\n\n${production.join("\n")}` : "",
  ]
    .filter((part) => part !== "")
    .join("\n\n");
}

function evidence(claim: Claim, guide: Guide): string {
  const source = guide.sources.find((candidate) => candidate.id === claim.sourceId);
  const quote = claim.quote === undefined ? "" : ` Quote: "${text(claim.quote)}"`;
  const cited = source === undefined ? "" : ` Source: ${source.id}.`;
  const tested = claim.testedBy === undefined ? "" : ` Tested by ${claim.testedBy}.`;
  return `**${claim.id}** (${EVIDENCE_LABELS[claim.evidence]}): ${text(claim.text)}${quote}${cited}${tested}`;
}

function footer(guide: Guide): string {
  const { meta } = guide;
  return [
    "---",
    `${meta.mode === "curated" ? "Curated" : "Generated"} ${formatTimestamp(meta.generatedAt)} with ${text(meta.model)}. Human verified: ${meta.humanVerified ? "yes" : "no"}.`,
  ].join("\n\n");
}

function composioTools(guide: Guide): string {
  const toolkit = guide.composio;
  if (toolkit === null || toolkit.tools.length === 0) return "";
  const auth = toolkit.managedAuth ? "Composio-managed OAuth available" : "no managed OAuth";
  return list(
    `Tools via Composio (${toolkit.tools.length}, ${auth}, checked ${formatTimestamp(toolkit.checkedAt)})`,
    toolkit.tools.map((tool) => `\`${tool.slug}\`: ${text(tool.name)}`),
  );
}

function list(title: string, items: readonly string[]): string {
  return items.length === 0 ? "" : `## ${title}\n\n${items.map((item) => `- ${item}`).join("\n")}`;
}

function refs(claimIds: readonly string[]): string {
  return claimIds.length === 0 ? "" : ` [${claimIds.join(", ")}]`;
}

// Guide text comes from the web and the model: keep it inert when the file is rendered.
function text(value: string): string {
  return value.replace(/\s+/g, " ").replace(/</g, "&lt;").replace(/>/g, "&gt;").trim();
}

function link(title: string, url: string): string {
  const label = text(title).replace(/[[\]]/g, "\\$&");
  return `[${label}](${url.replace(/\(/g, "%28").replace(/\)/g, "%29")})`;
}

function cell(value: string): string {
  return value.replace(/\|/g, "\\|");
}
