import { z } from "zod";

const StoredChecklistSchema = z.array(z.string().max(64)).max(200);

export function checklistStorageKey(slug: string): string {
  return `oauth-guides:checklist:${slug}`;
}

// localStorage is user-controlled input: anything unexpected means "nothing checked".
export function parseChecklist(raw: string | null): ReadonlySet<string> {
  if (raw === null) return new Set();
  try {
    const parsed = StoredChecklistSchema.safeParse(JSON.parse(raw));
    return new Set(parsed.success ? parsed.data : []);
  } catch {
    return new Set();
  }
}

export function serializeChecklist(checked: ReadonlySet<string>): string {
  return JSON.stringify([...checked].sort());
}
