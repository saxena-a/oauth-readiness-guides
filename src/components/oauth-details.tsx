import { formatTriState } from "@/lib/format";
import type { Claim, OAuthDetails as OAuth } from "@/lib/schema";
import { ClaimRefs } from "./claim-refs";
import { Section } from "./section";

export function OAuthDetails({
  oauth,
  claims,
}: {
  oauth: OAuth;
  claims: ReadonlyMap<string, Claim>;
}) {
  const rows: [string, string | undefined, boolean][] = [
    ["Authorize URL", oauth.authorizeUrl, true],
    ["Token URL", oauth.tokenUrl, true],
    ["PKCE", formatTriState(oauth.pkce), false],
    ["Refresh tokens", formatTriState(oauth.refreshTokens), false],
    ["Token lifetime", oauth.tokenLifetime, false],
    ["Scopes reference", oauth.scopesDocUrl, true],
    ["Redirect URI rules", oauth.redirectUriRules, false],
  ];
  return (
    <Section id="oauth" title="OAuth details">
      <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[max-content_1fr]">
        {rows.map(([label, value, isUrl]) => (
          <div key={label} className="contents">
            <dt className="text-zinc-600">{label}</dt>
            <dd className="break-all text-zinc-900">
              {value === undefined ? (
                <span className="text-zinc-600">Unknown</span>
              ) : isUrl ? (
                <a
                  href={value}
                  className="text-sky-800 underline hover:text-sky-950 focus-visible:outline-2 focus-visible:outline-zinc-900"
                  rel="noopener noreferrer nofollow"
                  target="_blank"
                >
                  {value}
                </a>
              ) : (
                value
              )}
            </dd>
          </div>
        ))}
      </dl>
      <p className="text-sm text-zinc-600">
        Supported by
        <ClaimRefs ids={oauth.claimIds} claims={claims} />
        {oauth.claimIds.length === 0 ? " no claims." : null}
      </p>
    </Section>
  );
}
