import { formatTriState } from "./format";
import type { Guide } from "./schema";

// Builds a .env-style starting point from the guide. Every URL in it already
// passed the guide's whitelist; model-written text is flattened to one line so
// it can never add a variable or break out of a comment.
export function quickStartConfig(guide: Guide): string {
  const prefix = envPrefix(guide.app.slug);
  const { oauth } = guide;
  const lines = [
    `# ${oneLine(guide.app.name)} OAuth, from the OAuth Readiness Guide`,
    `${prefix}_CLIENT_ID=`,
    `${prefix}_CLIENT_SECRET=`,
    variable(`${prefix}_AUTHORIZE_URL`, oauth.authorizeUrl),
    variable(`${prefix}_TOKEN_URL`, oauth.tokenUrl),
    `${prefix}_REDIRECT_URI=https://your-app.example.com/oauth/callback`,
    `${prefix}_SCOPES=`,
    "",
    `# PKCE: ${formatTriState(oauth.pkce)}. Refresh tokens: ${formatTriState(oauth.refreshTokens)}.`,
  ];
  if (oauth.tokenLifetime !== undefined) {
    lines.push(`# Token lifetime: ${oneLine(oauth.tokenLifetime)}`);
  }
  if (oauth.scopesDocUrl !== undefined) lines.push(`# Scopes reference: ${oauth.scopesDocUrl}`);
  if (oauth.redirectUriRules !== undefined) {
    lines.push(`# Redirect URI rules: ${oneLine(oauth.redirectUriRules)}`);
  }
  return `${lines.join("\n")}\n`;
}

function variable(name: string, value: string | undefined): string {
  return value === undefined ? `${name}=  # not found in the sources` : `${name}=${value}`;
}

function envPrefix(slug: string): string {
  const prefix = slug.toUpperCase().replace(/[^A-Z0-9]+/g, "_");
  return /^[A-Z]/.test(prefix) ? prefix : `APP_${prefix}`;
}

function oneLine(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}
