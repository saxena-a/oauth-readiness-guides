import "server-only";
import { z } from "zod";
import { err, ok, type Result } from "@/lib/result";
import type { ComposioTool } from "@/lib/schema";
import { safeFetch } from "@/server/net/safe-fetch";

const TOOLS_URL = "https://backend.composio.dev/api/v3.1/tools";
// Pages stay well under safe-fetch's 2 MB cap even with large input schemas.
const PAGE_SIZE = 100;
const MAX_PAGES = 10;
const MAX_DESCRIPTION = 400;

const PropertySchema = z.object({
  type: z.union([z.string(), z.array(z.string())]).optional(),
});

const ToolItemSchema = z.object({
  slug: z.string().min(1),
  name: z.string().min(1),
  description: z.string().default(""),
  scopes: z.array(z.string()).default([]),
  is_deprecated: z.boolean().default(false),
  input_parameters: z
    .object({
      properties: z.record(z.string(), PropertySchema).default({}),
      required: z.array(z.string()).default([]),
    })
    .default({ properties: {}, required: [] }),
});

const ToolsPageSchema = z.object({
  items: z.array(z.unknown()),
  next_cursor: z.string().nullable().optional(),
});

// Deprecated tools are left out, so the list is counted rather than Composio's total.
export async function listComposioTools(
  toolkitSlug: string,
  apiKey: string,
): Promise<Result<ComposioTool[], "unavailable">> {
  const tools: ComposioTool[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const url = new URL(TOOLS_URL);
    url.searchParams.set("toolkit_slug", toolkitSlug);
    url.searchParams.set("limit", String(PAGE_SIZE));
    if (cursor !== null) url.searchParams.set("cursor", cursor);

    const response = await safeFetch(url.href, { headers: { "x-api-key": apiKey } });
    if (!response.ok || response.value.status !== 200) return err("unavailable");
    const parsed = parseToolsPage(response.value.body);
    if (parsed === null) return err("unavailable");

    tools.push(...parsed.tools);
    cursor = parsed.nextCursor;
    if (cursor === null) break;
  }
  return ok(tools);
}

// Malformed items are skipped one by one so a single odd tool cannot hide the rest.
export function parseToolsPage(
  body: string,
): { tools: ComposioTool[]; nextCursor: string | null } | null {
  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    return null;
  }
  const page = ToolsPageSchema.safeParse(json);
  if (!page.success) return null;
  const tools = page.data.items.flatMap((item) => {
    const tool = ToolItemSchema.safeParse(item);
    return tool.success && !tool.data.is_deprecated ? [toTool(tool.data)] : [];
  });
  const nextCursor = page.data.next_cursor ?? null;
  return { tools, nextCursor: nextCursor === "" ? null : nextCursor };
}

function toTool(item: z.infer<typeof ToolItemSchema>): ComposioTool {
  const required = new Set(item.input_parameters.required);
  return {
    slug: item.slug,
    name: item.name.trim(),
    description: plainDescription(item.description),
    scopes: item.scopes,
    // Required inputs first, as a developer fills them in.
    inputs: Object.entries(item.input_parameters.properties)
      .map(([name, property]) => ({
        name,
        type: typeName(property.type),
        required: required.has(name),
      }))
      .sort((a, b) => Number(b.required) - Number(a.required)),
  };
}

function typeName(type: string | string[] | undefined): string {
  if (type === undefined) return "any";
  return Array.isArray(type) ? type.join(" | ") || "any" : type;
}

// Composio descriptions carry Markdown emphasis; the guide shows plain text.
function plainDescription(text: string): string {
  const plain = text
    .replace(/\*\*|__|`/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return plain.length <= MAX_DESCRIPTION
    ? plain
    : `${plain.slice(0, MAX_DESCRIPTION - 1).trimEnd()}…`;
}
