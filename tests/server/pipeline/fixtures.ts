import type { Probe } from "@/lib/schema";
import type { Extraction } from "@/server/pipeline/extract";
import type { ResearchSource } from "@/server/pipeline/types";

export const NOW = "2026-12-05T10:00:00.000Z";

export const SOURCES: ResearchSource[] = [
  {
    id: "src-1",
    url: "https://developers.linear.app/docs/oauth/authentication",
    title: "OAuth 2.0 authentication",
    kind: "official",
    text: `# OAuth 2.0 authentication

Create an OAuth2 application in   Linear settings.
Redirect the user to https://linear.app/oauth/authorize with your client_id.
Exchange the code at https://api.linear.app/oauth/token.
Access tokens are valid for 24 hours. Apps that request admin scope must be reviewed.`,
  },
  {
    id: "src-2",
    url: "https://example-blog.com/linear-oauth",
    title: "Linear OAuth tutorial",
    kind: "third_party",
    text: "Setting up Linear OAuth took me about ten minutes.",
  },
];

export function fact(value: boolean | null, claimIds: string[] = []) {
  return { value, claimIds };
}

export function extraction(overrides: Partial<Extraction> = {}): Extraction {
  return {
    verdict: "Linear OAuth apps work in minutes; admin scope needs review.",
    developerDocsUrl: "https://developers.linear.app/docs/oauth/authentication",
    devTime: { min: 10, max: 30, unit: "minutes", basis: "estimate", claimIds: [] },
    productionTime: { min: 1, max: 2, unit: "weeks", basis: "estimate", claimIds: [] },
    rubric: {
      productionReview: fact(false),
      businessVerification: fact(false),
      securityAssessment: fact(false),
      noSelfServe: fact(false),
    },
    oauth: {
      authorizeUrl: "https://linear.app/oauth/authorize",
      tokenUrl: null,
      pkce: null,
      refreshTokens: null,
      tokenLifetime: "24 hours",
      scopesDocUrl: null,
      redirectUriRules: null,
      claimIds: ["m-authorize"],
    },
    devTrack: [
      {
        title: "Create an OAuth application",
        detail: "Open Linear settings and create an OAuth2 application.",
        actor: "developer",
        effortMinutes: 5,
        url: "https://developers.linear.app/docs/oauth/authentication",
        claimIds: ["m-create"],
        imageIds: [],
      },
    ],
    productionTrack: [],
    requirements: [{ item: "A Linear workspace", requiredFor: "dev", claimIds: ["m-create"] }],
    gotchas: [{ title: "Short-lived tokens", detail: "Tokens last a day.", claimIds: ["m-ttl"] }],
    uncertainties: ["Whether refresh tokens are issued."],
    claims: [
      {
        id: "m-create",
        text: "OAuth apps are created in Linear settings.",
        sourceId: "src-1",
        quote: "Create an OAuth2 application in Linear settings.",
      },
      {
        id: "m-authorize",
        text: "The authorize endpoint is https://linear.app/oauth/authorize.",
        sourceId: "src-1",
        quote: "Redirect the user to https://linear.app/oauth/authorize with your client_id.",
      },
      {
        id: "m-ttl",
        text: "Access tokens last 24 hours.",
        sourceId: "src-1",
        quote: "access tokens are valid for 24 hours.",
      },
    ],
    ...overrides,
  };
}

export function authorizeProbe(ok: boolean): Probe {
  return {
    id: "p-authorize",
    name: "authorize_endpoint",
    target: "https://linear.app/oauth/authorize",
    ok,
    observation: "HTTP 400 from linear.app: invalid client_id",
    ranAt: NOW,
  };
}
