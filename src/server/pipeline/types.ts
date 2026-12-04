import "server-only";
import type { Source } from "@/lib/schema";

export type ResolvedApp = {
  name: string;
  slug: string;
  website: string;
  developerDomain: string | null;
};

// Text is the fetched page content the model saw; it never leaves the server.
export type ResearchSource = Source & { text: string };
