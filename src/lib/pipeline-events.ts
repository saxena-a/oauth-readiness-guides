import type { Probe } from "./schema";

export type PipelineStage =
  "resolve" | "research" | "extract" | "probe" | "verify" | "score" | "save";

export type PipelineEvent =
  | { type: "stage"; stage: PipelineStage; status: "start" | "done" | "error"; detail: string }
  | { type: "source"; url: string; title: string }
  | { type: "probe"; name: Probe["name"]; ok: boolean; observation: string }
  | { type: "done"; slug: string }
  | { type: "error"; message: string };
