import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { createMcpServer } from "@/server/mcp/server";
import { clientIp } from "@/server/ratelimit";
import { guideSaved } from "@/server/store/cached-guides";

// generate_guide runs the full pipeline inside the request, like POST /api/generate.
export const maxDuration = 300;

// Stateless Streamable HTTP: a fresh server per request, nothing kept between calls.
async function handle(request: Request): Promise<Response> {
  const server = createMcpServer({
    origin: new URL(request.url).origin,
    ip: clientIp(request.headers),
    guideSaved,
  });
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  await server.connect(transport);
  return transport.handleRequest(request);
}

export { handle as DELETE, handle as GET, handle as POST };
