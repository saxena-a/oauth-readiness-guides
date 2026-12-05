import type { Actor, Duration, Evidence, Probe } from "./schema";

export const EVIDENCE_LABELS: Record<Evidence, string> = {
  tested: "Tested",
  sourced: "Sourced",
  unverified: "Unverified",
};

export const ACTOR_LABELS: Record<Actor, string> = {
  agent: "Agent",
  developer: "Developer",
  provider: "Provider",
};

export const PROBE_LABELS: Record<Probe["name"], string> = {
  docs_reachable: "Docs reachable",
  oidc_discovery: "OpenID discovery",
  authorize_endpoint: "Authorize endpoint",
  composio_managed: "Composio managed auth",
};

export function formatDuration(duration: Duration): string {
  const range =
    duration.min === duration.max ? `${duration.min}` : `${duration.min}–${duration.max}`;
  const unit = duration.max === 1 ? duration.unit.replace(/s$/, "") : duration.unit;
  return `${range} ${unit}`;
}

export function formatBasis(duration: Duration): string {
  return duration.basis === "sourced" ? "from sources" : "estimate";
}

export function formatTriState(value: boolean | null): string {
  if (value === null) return "Unknown";
  return value ? "Yes" : "No";
}

const DATE_FORMAT = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
});

export function formatTimestamp(iso: string): string {
  return `${DATE_FORMAT.format(new Date(iso))} UTC`;
}

const DAY_FORMAT = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "UTC" });

export function formatDate(iso: string): string {
  return DAY_FORMAT.format(new Date(iso));
}

export function displayHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}
