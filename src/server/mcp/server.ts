import "server-only";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { formatBasis, formatDuration } from "@/lib/format";
import type { GuideSummaryView } from "@/lib/guide-summary";
import { guideToMarkdown } from "@/lib/markdown";
import { DifficultyLabelSchema, type Guide } from "@/lib/schema";
import { normalizeAppInput } from "@/lib/slug";
import { runPipeline } from "@/server/pipeline";
import { checkGenerateRateLimit } from "@/server/ratelimit";
import { onSaved } from "@/server/pipeline/on-saved";
import { readGuide, readGuideList } from "@/server/store/cached-guides";

type McpContext = { origin: string; ip: string; guideSaved: (slug: string) => void };

type ToolResult = { content: { type: "text"; text: string }[]; isError?: boolean };

const INSTRUCTIONS = `OAuth Readiness answers how long it takes to get a provider's OAuth app working in dev and approved for production.
Call get_guide first. If there is no guide yet, call generate_guide, which researches the app's official docs live and takes one to four minutes.
Each claim in a guide carries an evidence level computed in code: tested, sourced or unverified. Tell the user which facts are unverified.`;

export function createMcpServer(context: McpContext): McpServer {
  const server = new McpServer(
    { name: "oauth-readiness", version: "1.0.0" },
    { instructions: INSTRUCTIONS },
  );

  server.registerTool(
    "list_guides",
    {
      title: "List OAuth guides",
      description:
        "List every app with a guide: difficulty, dev and production time, and a link. Optionally filter by difficulty.",
      inputSchema: { difficulty: DifficultyLabelSchema.optional() },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ difficulty }) => {
      const guides = await readGuideList();
      if (!guides.ok) return failure("The guide library is unavailable right now.");
      const shown = guides.value.filter(
        (guide) => difficulty === undefined || guide.difficultyLabel === difficulty,
      );
      if (shown.length === 0) return text("No guides match.");
      return text(shown.map((guide) => summaryLine(guide, context.origin)).join("\n"));
    },
  );

  server.registerTool(
    "get_guide",
    {
      title: "Get an OAuth guide",
      description:
        "Get the full OAuth readiness guide for an app, as Markdown: verdict, difficulty, dev and production steps with who does each, requirements, OAuth endpoints, gotchas, open questions and evidence.",
      inputSchema: {
        app: z.string().describe("App name or website, e.g. 'Slack' or 'notion.so'."),
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ app }) => {
      const input = normalizeAppInput(app);
      if (!input.ok) return failure("Give an app name or website, such as Slack or notion.so.");
      const guide = await readGuide(input.value.slug);
      if (!guide.ok) return failure("Guides are unavailable right now.");
      if (guide.value === null) {
        return text(`No guide for ${app} yet. Call generate_guide to research it live.`);
      }
      return text(withLink(guide.value, context.origin));
    },
  );

  server.registerTool(
    "generate_guide",
    {
      title: "Generate an OAuth guide",
      description:
        "Research an app's official documentation live and write its OAuth readiness guide. Returns an existing guide immediately. New guides take one to four minutes and are rate limited per caller.",
      inputSchema: { app: z.string().describe("App name or website, e.g. 'Zoom' or 'daily.dev'.") },
      annotations: { readOnlyHint: false, idempotentHint: true, openWorldHint: true },
    },
    async ({ app }) => {
      const input = normalizeAppInput(app);
      if (!input.ok) return failure("Give an app name or website, such as Slack or notion.so.");

      // Same rules as the website: cache hits are free, new guides spend the IP's budget.
      const existing = await readGuide(input.value.slug);
      if (existing.ok && existing.value !== null) {
        return text(withLink(existing.value, context.origin));
      }
      const decision = await checkGenerateRateLimit(context.ip);
      if (!decision.ok) return failure("Generation is unavailable right now. Try again shortly.");
      if (!decision.value.allowed) {
        const minutes = Math.ceil(decision.value.retryAfterSeconds / 60);
        return failure(
          `The limit is ${decision.value.limit} new guides per hour. Try again in ${minutes} minutes, or use list_guides.`,
        );
      }

      for await (const event of onSaved(runPipeline(app), context.guideSaved)) {
        if (event.type === "error") return failure(event.message);
        if (event.type === "done") {
          const guide = await readGuide(event.slug);
          if (!guide.ok || guide.value === null) return failure("The guide could not be loaded.");
          return text(withLink(guide.value, context.origin));
        }
      }
      return failure("Generation ended without a guide.");
    },
  );

  return server;
}

function summaryLine(guide: GuideSummaryView, origin: string): string {
  return `- ${guide.name} (${guide.slug}): ${guide.difficultyLabel} ${guide.difficulty}/5, dev ${formatDuration(guide.devTime)} (${formatBasis(guide.devTime)}), production ${formatDuration(guide.productionTime)} (${formatBasis(guide.productionTime)}). ${origin}/apps/${guide.slug}`;
}

function withLink(guide: Guide, origin: string): string {
  return `${guideToMarkdown(guide)}\nShareable link: ${origin}/apps/${guide.app.slug}\n`;
}

function text(value: string): ToolResult {
  return { content: [{ type: "text", text: value }] };
}

function failure(message: string): ToolResult {
  return { content: [{ type: "text", text: message }], isError: true };
}
