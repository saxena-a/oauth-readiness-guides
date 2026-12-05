import { formatTriState } from "@/lib/format";
import type { Claim, OAuthDetails as OAuth } from "@/lib/schema";
import { ClaimRefs } from "./claim-refs";
import { CopyButton } from "./copy-button";
import { Section } from "./section";

type Row = { label: string; value: string | undefined; kind: "endpoint" | "link" | "text" };

export function OAuthDetails({
  oauth,
  claims,
}: {
  oauth: OAuth;
  claims: ReadonlyMap<string, Claim>;
}) {
  const rows: Row[] = [
    { label: "Authorize URL", value: oauth.authorizeUrl, kind: "endpoint" },
    { label: "Token URL", value: oauth.tokenUrl, kind: "endpoint" },
    { label: "PKCE", value: formatTriState(oauth.pkce), kind: "text" },
    { label: "Refresh tokens", value: formatTriState(oauth.refreshTokens), kind: "text" },
    { label: "Token lifetime", value: oauth.tokenLifetime, kind: "text" },
    { label: "Scopes reference", value: oauth.scopesDocUrl, kind: "link" },
    { label: "Redirect URI rules", value: oauth.redirectUriRules, kind: "text" },
  ];
  const known = rows.filter((row) => row.value !== undefined && row.value !== "Unknown");
  const unknown = rows.filter((row) => !known.includes(row)).map((row) => row.label);
  return (
    <Section id="oauth" title="OAuth details">
      {known.length === 0 ? null : (
        <dl className="divide-y divide-zinc-100 overflow-hidden rounded-2xl border border-zinc-200 bg-white text-sm">
          {known.map((row) => (
            <div key={row.label} className="grid gap-1 px-5 py-3 sm:grid-cols-[10rem_1fr] sm:gap-4">
              <dt className="text-zinc-500">{row.label}</dt>
              <dd className="min-w-0 text-zinc-900">
                <RowValue row={row} />
              </dd>
            </div>
          ))}
        </dl>
      )}
      {unknown.length === 0 ? null : (
        <p className="text-sm text-zinc-500">
          Not found in the sources: {unknown.join(", ").toLowerCase()}.
        </p>
      )}
      {oauth.claimIds.length === 0 ? null : (
        <p className="text-sm text-zinc-500">
          Supported by
          <ClaimRefs ids={oauth.claimIds} claims={claims} />
        </p>
      )}
    </Section>
  );
}

function RowValue({ row }: { row: Row }) {
  if (row.value === undefined || row.kind === "text") return <>{row.value}</>;
  return (
    <span className="flex items-start gap-2">
      <a
        href={row.value}
        className={`min-w-0 break-all text-sky-800 underline decoration-sky-800/30 underline-offset-2 hover:decoration-sky-800 focus-visible:outline-2 focus-visible:outline-zinc-900 ${row.kind === "endpoint" ? "font-mono text-[13px]" : ""}`}
        rel="noopener noreferrer nofollow"
        target="_blank"
      >
        {row.value}
      </a>
      {row.kind === "endpoint" ? (
        <CopyButton text={row.value} label="Copy" description={row.label} compact />
      ) : null}
    </span>
  );
}
