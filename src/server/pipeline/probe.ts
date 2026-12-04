import "server-only";
import { z } from "zod";
import type { Probe } from "@/lib/schema";
import { getEnv } from "@/server/env";
import { safeFetch, type SafeResponse } from "@/server/net/safe-fetch";
import type { Extraction } from "./extract";
import type { ResearchSource } from "./types";
import { keySet, urlKey, urlsInText } from "./urls";

export type ProbeOutcome = { probe: Probe; composioManaged?: boolean };

const EXCERPT_LENGTH = 300;
const COMPOSIO_TOOLKIT_URL = "https://backend.composio.dev/api/v3.1/toolkits/";

const DiscoverySchema = z.object({
  issuer: z.string(),
  authorization_endpoint: z.string().optional(),
});

const ComposioToolkitSchema = z.object({
  composio_managed_auth: z.array(z.unknown()),
  composio_managed_auth_schemes: z.array(z.string()).optional(),
});

type ProbePlan = {
  docsUrls: string[];
  authorizeUrl: string | null;
  composioSlug: string | null;
};

// Only URLs that appear in fetched pages are probed, so a model-invented URL is never fetched.
export function planProbes(
  slug: string,
  extraction: Extraction,
  sources: readonly ResearchSource[],
): ProbePlan {
  const citedSourceIds = new Set(extraction.claims.map((claim) => claim.sourceId));
  const docsUrls = sources
    .filter((source) => source.kind === "official" && citedSourceIds.has(source.id))
    .map((source) => source.url);

  const pageUrls = keySet(sources.flatMap((source) => [source.url, ...urlsInText(source.text)]));
  const authorizeKey =
    extraction.oauth.authorizeUrl === null ? null : urlKey(extraction.oauth.authorizeUrl);
  const authorizeUrl = authorizeKey !== null && pageUrls.has(authorizeKey) ? authorizeKey : null;

  const composioSlug = getEnv().COMPOSIO_API_KEY === undefined ? null : slug.replace(/-/g, "");
  return { docsUrls, authorizeUrl, composioSlug };
}

export function startProbes(plan: ProbePlan, now: () => string): Promise<ProbeOutcome>[] {
  const probes = plan.docsUrls.map((url, index) => probeDocs(url, index + 1, now));
  if (plan.authorizeUrl !== null) {
    probes.push(probeDiscovery(plan.authorizeUrl, now), probeAuthorize(plan.authorizeUrl, now));
  }
  if (plan.composioSlug !== null) probes.push(probeComposio(plan.composioSlug, now));
  return probes;
}

async function probeDocs(url: string, index: number, now: () => string): Promise<ProbeOutcome> {
  const response = await safeFetch(url);
  const ok = response.ok && response.value.status >= 200 && response.value.status < 400;
  const observation = response.ok ? `HTTP ${response.value.status}` : failure(response.error);
  return outcome(
    { id: `p-docs-${index}`, name: "docs_reachable", target: url, ok, observation },
    now,
  );
}

async function probeDiscovery(authorizeUrl: string, now: () => string): Promise<ProbeOutcome> {
  const target = `${new URL(authorizeUrl).origin}/.well-known/openid-configuration`;
  const response = await safeFetch(target);
  const base = { id: "p-oidc", name: "oidc_discovery", target } as const;
  if (!response.ok)
    return outcome({ ...base, ok: false, observation: failure(response.error) }, now);

  const document = parseJson(response.value.body, DiscoverySchema);
  if (response.value.status !== 200 || document === null) {
    return outcome(
      {
        ...base,
        ok: false,
        observation: `No OpenID discovery document (HTTP ${response.value.status})`,
      },
      now,
    );
  }
  const endpoint = document.authorization_endpoint ?? "none listed";
  return outcome(
    {
      ...base,
      ok: true,
      observation: `Discovery document found. Issuer ${document.issuer}; authorization endpoint ${endpoint}`,
    },
    now,
  );
}

async function probeAuthorize(authorizeUrl: string, now: () => string): Promise<ProbeOutcome> {
  const url = new URL(authorizeUrl);
  url.searchParams.set("client_id", "probe_invalid");
  url.searchParams.set("response_type", "code");
  url.searchParams.set("redirect_uri", "https://example.com/callback");

  const response = await safeFetch(url.href);
  const base = { id: "p-authorize", name: "authorize_endpoint", target: authorizeUrl } as const;
  if (!response.ok)
    return outcome({ ...base, ok: false, observation: failure(response.error) }, now);

  // The endpoint is confirmed when it answers without a server error; a rejection is expected.
  return outcome(
    {
      ...base,
      ok: response.value.status < 500,
      observation: describeRejection(response.value),
    },
    now,
  );
}

async function probeComposio(toolkitSlug: string, now: () => string): Promise<ProbeOutcome> {
  const target = `${COMPOSIO_TOOLKIT_URL}${encodeURIComponent(toolkitSlug)}`;
  const apiKey = getEnv().COMPOSIO_API_KEY ?? "";
  const response = await safeFetch(target, { headers: { "x-api-key": apiKey } });
  const base = { id: "p-composio", name: "composio_managed", target } as const;
  if (!response.ok)
    return outcome({ ...base, ok: false, observation: failure(response.error) }, now);

  if (response.value.status === 404) {
    return {
      ...outcome(
        { ...base, ok: true, observation: `No Composio toolkit named ${toolkitSlug}` },
        now,
      ),
      composioManaged: false,
    };
  }
  const toolkit = parseJson(response.value.body, ComposioToolkitSchema);
  if (response.value.status !== 200 || toolkit === null) {
    return outcome(
      {
        ...base,
        ok: false,
        observation: `Unexpected Composio response (HTTP ${response.value.status})`,
      },
      now,
    );
  }

  const managed = toolkit.composio_managed_auth.length > 0;
  const schemes = toolkit.composio_managed_auth_schemes?.join(", ") ?? "";
  const observation = managed
    ? `Composio manages auth for ${toolkitSlug}${schemes ? ` (${schemes})` : ""}`
    : `Composio has a ${toolkitSlug} toolkit but no managed auth`;
  return { ...outcome({ ...base, ok: true, observation }, now), composioManaged: managed };
}

function outcome(probe: Omit<Probe, "ranAt">, now: () => string): ProbeOutcome {
  return { probe: { ...probe, ranAt: now() } };
}

function describeRejection(response: SafeResponse): string {
  const excerpt = textExcerpt(response.body);
  const landed = new URL(response.url).host;
  return `HTTP ${response.status} from ${landed}${excerpt ? `: ${excerpt}` : ""}`;
}

function textExcerpt(body: string): string {
  return body
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, EXCERPT_LENGTH);
}

function failure(error: string): string {
  return `Request failed: ${error.replace(/_/g, " ")}`;
}

function parseJson<T>(body: string, schema: z.ZodType<T>): T | null {
  try {
    const parsed = schema.safeParse(JSON.parse(body));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
