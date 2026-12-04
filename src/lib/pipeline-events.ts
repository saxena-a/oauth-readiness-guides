import { z } from "zod";
import { ProbeSchema } from "./schema";

export const PIPELINE_STAGES = [
  "resolve",
  "research",
  "extract",
  "probe",
  "verify",
  "score",
  "save",
] as const;

const PipelineStageSchema = z.enum(PIPELINE_STAGES);

// Shared by the server that emits events and the browser that parses the stream.
export const PipelineEventSchema = z.discriminatedUnion("type", [
  z.strictObject({
    type: z.literal("stage"),
    stage: PipelineStageSchema,
    status: z.enum(["start", "done", "error"]),
    detail: z.string(),
  }),
  z.strictObject({ type: z.literal("source"), url: z.string(), title: z.string() }),
  z.strictObject({
    type: z.literal("probe"),
    name: ProbeSchema.shape.name,
    ok: z.boolean(),
    observation: z.string(),
  }),
  z.strictObject({ type: z.literal("done"), slug: z.string() }),
  z.strictObject({ type: z.literal("error"), message: z.string() }),
]);

export type PipelineStage = z.infer<typeof PipelineStageSchema>;
export type PipelineEvent = z.infer<typeof PipelineEventSchema>;
