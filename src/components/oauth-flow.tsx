import { displayHost } from "@/lib/format";
import type { OAuthDetails } from "@/lib/schema";

type Message = { from: 0 | 1 | 2; to: 0 | 1 | 2; label: string; note?: string };

const LANES = [120, 360, 600];

// The authorization code flow drawn for this provider, using only details the guide
// knows. Unknown values are named as unknown rather than guessed.
export function OAuthFlow({ appName, oauth }: { appName: string; oauth: OAuthDetails }) {
  const authorizeHost =
    oauth.authorizeUrl === undefined ? "authorize URL (unknown)" : displayPath(oauth.authorizeUrl);
  const tokenHost =
    oauth.tokenUrl === undefined ? "token URL (unknown)" : displayPath(oauth.tokenUrl);
  const pkce = oauth.pkce === true;
  const messages: Message[] = [
    {
      from: 1,
      to: 0,
      label: "Redirect to sign in",
      note: `${authorizeHost}${pkce ? " + code_challenge" : ""}`,
    },
    { from: 0, to: 2, label: "Sign in and approve scopes" },
    { from: 2, to: 1, label: "Redirect to your callback", note: "?code=…&state=…" },
    {
      from: 1,
      to: 2,
      label: "Exchange the code",
      note: `POST ${tokenHost}${pkce ? " + code_verifier" : ""}`,
    },
    {
      from: 2,
      to: 1,
      label: "Access token",
      note:
        oauth.refreshTokens === true
          ? "+ refresh token"
          : oauth.refreshTokens === false
            ? "no refresh token"
            : "refresh token: unknown",
    },
  ];
  const actors = ["User", "Your app", appName];
  const top = 56;
  const gap = 58;
  const height = top + messages.length * gap + 24;

  return (
    <figure className="min-w-0 space-y-3 rounded-2xl border border-zinc-200 bg-white p-5">
      <figcaption className="flex items-center justify-between gap-2">
        <span className="text-sm font-medium text-zinc-900">OAuth flow</span>
        <span className="text-xs text-zinc-500">Authorization code{pkce ? " with PKCE" : ""}</span>
      </figcaption>
      {/* The list is the diagram on small screens and its text alternative elsewhere. */}
      <ol className="space-y-3 sm:sr-only">
        {messages.map((message, index) => (
          <li key={message.label} className="flex gap-3 text-sm">
            <span
              aria-hidden="true"
              className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-zinc-900 text-[11px] font-semibold text-white"
            >
              {index + 1}
            </span>
            <span className="min-w-0">
              <span className="text-zinc-500">
                {actors[message.from]} → {actors[message.to]}
              </span>
              <span className="block font-medium text-zinc-900">{message.label}</span>
              {message.note === undefined ? null : (
                <span className="block font-mono text-xs break-all text-zinc-500">
                  {message.note}
                </span>
              )}
            </span>
          </li>
        ))}
      </ol>
      <div className="hidden overflow-x-auto sm:block">
        <svg
          aria-hidden="true"
          viewBox={`0 0 720 ${height}`}
          className="mx-auto w-full max-w-3xl min-w-[36rem] text-zinc-900"
          fontFamily="var(--font-sans)"
        >
          <defs>
            <marker
              id="arrow"
              viewBox="0 0 10 10"
              refX="9"
              refY="5"
              markerWidth="7"
              markerHeight="7"
              orient="auto-start-reverse"
            >
              <path d="M0 0 L10 5 L0 10 z" fill="currentColor" />
            </marker>
          </defs>
          {actors.map((actor, index) => (
            <g key={actor}>
              <rect
                x={(LANES[index] ?? 0) - 70}
                y={8}
                width={140}
                height={32}
                rx={10}
                className="fill-zinc-100"
              />
              <text x={LANES[index]} y={29} textAnchor="middle" fontSize={13} fontWeight={600}>
                {truncate(actor, 18)}
              </text>
              <line
                x1={LANES[index]}
                x2={LANES[index]}
                y1={40}
                y2={height - 8}
                className="stroke-zinc-200"
                strokeDasharray="4 4"
              />
            </g>
          ))}
          {messages.map((message, index) => {
            const y = top + index * gap + 18;
            const from = LANES[message.from] ?? 0;
            const to = LANES[message.to] ?? 0;
            const middle = (from + to) / 2;
            return (
              <g key={message.label}>
                <circle cx={Math.min(from, to) + 14} cy={y - 16} r={9} className="fill-zinc-900" />
                <text
                  x={Math.min(from, to) + 14}
                  y={y - 12.5}
                  textAnchor="middle"
                  fontSize={10}
                  fontWeight={600}
                  className="fill-white"
                >
                  {index + 1}
                </text>
                <text x={middle} y={y - 8} textAnchor="middle" fontSize={12.5} fontWeight={500}>
                  {message.label}
                </text>
                <line
                  x1={from}
                  x2={to}
                  y1={y}
                  y2={y}
                  stroke="currentColor"
                  strokeWidth={1.25}
                  markerEnd="url(#arrow)"
                />
                {message.note === undefined ? null : (
                  <text
                    x={middle}
                    y={y + 16}
                    textAnchor="middle"
                    fontSize={11}
                    className="fill-zinc-500"
                    fontFamily="var(--font-mono)"
                  >
                    {truncate(message.note, 46)}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </figure>
  );
}

function displayPath(url: string): string {
  const host = displayHost(url);
  try {
    const path = new URL(url).pathname;
    return path === "/" ? host : `${host}${path}`;
  } catch {
    return host;
  }
}

function truncate(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max - 1)}…`;
}
