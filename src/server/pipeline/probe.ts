import "server-only";
import { z } from "zod";
import type { ComposioToolkit, Probe } from "@/lib/schema";
import { getEnv } from "@/server/env";
import { safeFetch, type SafeResponse } from "@/server/net/safe-fetch";
import { listComposioTools } from "./composio-tools";
import type { Extraction } from "./extract";
import type { ResearchSource, ResolvedApp } from "./types";
import { baseDomain, hostOf, keySet, urlKey, urlsInText } from "./urls";

export type ProbeOutcome = {
  probe: Probe;
  composioManaged?: boolean;
  composio?: ComposioToolkit;
};

const EXCERPT_LENGTH = 300;
const COMPOSIO_TOOLKIT_URL = "https://backend.composio.dev/api/v3.1/toolkits/";

const DiscoverySchema = z.object({
  issuer: z.string(),
  authorization_endpoint: z.string().optional(),
});

const ComposioToolkitSchema = z.object({
  composio_managed_auth: z.array(z.unknown()),
  composio_managed_auth_schemes: z.array(z.string()).optional(),
  meta: z.object({ app_url: z.string().optional() }).optional(),
});

// Composio slugs are short and shared across products ("daily" is daily.co, not
// daily.dev), so a toolkit counts only if its app_url is on one of the app's domains
// or on a domain that is exactly the app's name (notion.so for Notion at notion.com).
type ComposioLookup = { slugs: string[]; domains: string[]; compactName: string };

type ProbePlan = {
  docsUrls: string[];
  authorizeUrl: string | null;
  composio: ComposioLookup | null;
};

// Only URLs that appear in fetched pages are probed, so a model-invented URL is never fetched.
export function planProbes(
  app: ResolvedApp,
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

  const compactName = app.name.toLowerCase().replace(/[^a-z0-9]/g, "");
  const domains = [hostOf(app.website), app.developerDomain].flatMap((host) =>
    host === null ? [] : [baseDomain(host)],
  );
  // Most specific first: "Microsoft Outlook" is Composio's "outlook".
  const words = app.name
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length >= 4)
    .reverse();
  const composio =
    getEnv().COMPOSIO_API_KEY === undefined
      ? null
      : {
          slugs: [...new Set([compactName, app.slug.replace(/-/g, ""), ...words])].filter(
            (slug) => slug !== "",
          ),
          domains: [...new Set(domains)],
          compactName,
        };
  return { docsUrls, authorizeUrl, composio };
}

export function startProbes(plan: ProbePlan, now: () => string): Promise<ProbeOutcome>[] {
  const probes = plan.docsUrls.map((url, index) => probeDocs(url, index + 1, now));
  if (plan.authorizeUrl !== null) {
    probes.push(probeDiscovery(plan.authorizeUrl, now), probeAuthorize(plan.authorizeUrl, now));
  }
  if (plan.composio !== null) probes.push(probeComposio(plan.composio, now));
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

async function probeComposio(lookup: ComposioLookup, now: () => string): Promise<ProbeOutcome> {
  const apiKey = getEnv().COMPOSIO_API_KEY ?? "";
  let mismatch: { target: string; slug: string; host: string } | null = null;
  let target = `${COMPOSIO_TOOLKIT_URL}${encodeURIComponent(lookup.slugs[0] ?? "")}`;

  for (const toolkitSlug of lookup.slugs) {
    target = `${COMPOSIO_TOOLKIT_URL}${encodeURIComponent(toolkitSlug)}`;
    const base = { id: "p-composio", name: "composio_managed", target } as const;
    const response = await safeFetch(target, { headers: { "x-api-key": apiKey } });
    if (!response.ok)
      return outcome({ ...base, ok: false, observation: failure(response.error) }, now);
    if (response.value.status === 404) continue;
    if (response.value.status === 401 || response.value.status === 403) {
      // A key problem says nothing about the app, so it is reported as such.
      return outcome(
        {
          ...base,
          ok: false,
          observation: `Composio API key cannot read toolkits (HTTP ${response.value.status}). Use a key with toolkits read access.`,
        },
        now,
      );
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
    const appHost = hostOf(toolkit.meta?.app_url ?? "");
    if (appHost !== null && !isAppDomain(appHost, lookup)) {
      mismatch ??= { target, slug: toolkitSlug, host: appHost };
      continue;
    }
    return composioFound(toolkitSlug, toolkit, base, apiKey, now);
  }

  const base = { id: "p-composio", name: "composio_managed", ok: true } as const;
  if (mismatch !== null) {
    // Another product owns the slug, so whether Composio covers this app stays unknown.
    return outcome(
      {
        ...base,
        target: mismatch.target,
        observation: `Composio's "${mismatch.slug}" toolkit is for ${mismatch.host}, not this app`,
      },
      now,
    );
  }
  return {
    ...outcome(
      { ...base, target, observation: `No Composio toolkit named ${lookup.slugs.join(" or ")}` },
      now,
    ),
    composioManaged: false,
  };
}

function isAppDomain(host: string, lookup: ComposioLookup): boolean {
  const base = baseDomain(host);
  return lookup.domains.includes(base) || base.split(".")[0] === lookup.compactName;
}

async function composioFound(
  toolkitSlug: string,
  toolkit: z.infer<typeof ComposioToolkitSchema>,
  base: { id: string; name: "composio_managed"; target: string },
  apiKey: string,
  now: () => string,
): Promise<ProbeOutcome> {
  const managed = toolkit.composio_managed_auth.length > 0;
  const authSchemes = toolkit.composio_managed_auth_schemes ?? [];
  const schemes = authSchemes.join(", ");
  const listing = await listComposioTools(toolkitSlug, apiKey);
  const total = listing.ok ? listing.value.length : 0;
  const toolCount = listing.ok
    ? `, ${total} ${total === 1 ? "tool" : "tools"}`
    : ", tool list unavailable";
  const observation = managed
    ? `Composio manages auth for ${toolkitSlug}${schemes ? ` (${schemes})` : ""}${toolCount}`
    : `Composio has a ${toolkitSlug} toolkit but no managed auth${toolCount}`;
  const checked = outcome({ ...base, ok: true, observation }, now);
  return {
    ...checked,
    composioManaged: managed,
    ...(listing.ok
      ? {
          composio: {
            slug: toolkitSlug,
            authSchemes,
            managedAuth: managed,
            tools: listing.value,
            checkedAt: checked.probe.ranAt,
          },
        }
      : {}),
  };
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
