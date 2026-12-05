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

const MINUTES_PER: Record<Duration["unit"], number> = {
  minutes: 1,
  hours: 60,
  days: 60 * 24,
  weeks: 60 * 24 * 7,
};

// Keeps the unit the duration was written in and steps up only when the number is
// unreadably large, so "604800 minutes" reads "60 weeks". No value is invented.
const STEP_UP: Partial<Record<Duration["unit"], { limit: number; next: Duration["unit"] }>> = {
  minutes: { limit: 180, next: "hours" },
  hours: { limit: 72, next: "days" },
  days: { limit: 21, next: "weeks" },
};

export function formatDuration(duration: Duration): string {
  if (duration.max <= 0) return "Not estimated";
  let unit = duration.unit;
  let step = STEP_UP[unit];
  while (
    step !== undefined &&
    (duration.max * MINUTES_PER[duration.unit]) / MINUTES_PER[unit] > step.limit
  ) {
    unit = step.next;
    step = STEP_UP[unit];
  }
  const scale = MINUTES_PER[duration.unit] / MINUTES_PER[unit];
  const round = (value: number) => Math.round(value * scale * 10) / 10;
  const low = round(duration.min);
  const high = round(duration.max);
  const range = low === 0 ? `Up to ${high}` : low === high ? `${high}` : `${low}–${high}`;
  const label = high === 1 ? unit.replace(/s$/, "") : unit;
  return `${range} ${label}`;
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
