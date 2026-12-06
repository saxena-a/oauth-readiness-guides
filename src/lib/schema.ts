import { z } from "zod";
import { SlugSchema } from "./slug";

const IdSchema = z.string().min(1).max(100);
const TextSchema = z.string().min(1);
const TimestampSchema = z.iso.datetime({ offset: true });
const WebUrlSchema = z.url({ protocol: /^https?$/ });

export const EvidenceSchema = z.enum(["tested", "sourced", "unverified"]);
export const ActorSchema = z.enum(["agent", "developer", "provider"]);

export const DurationSchema = z
  .strictObject({
    min: z.number().nonnegative(),
    max: z.number().nonnegative(),
    unit: z.enum(["minutes", "hours", "days", "weeks"]),
    basis: z.enum(["sourced", "estimate"]),
  })
  .refine((duration) => duration.min <= duration.max, {
    message: "min must not exceed max",
    path: ["max"],
  });

export const SourceSchema = z.strictObject({
  id: IdSchema,
  url: WebUrlSchema,
  title: TextSchema,
  kind: z.enum(["official", "third_party"]),
});

export const ClaimSchema = z
  .strictObject({
    id: IdSchema,
    text: TextSchema,
    evidence: EvidenceSchema,
    sourceId: IdSchema.optional(),
    quote: TextSchema.optional(),
    testedBy: z.enum(["probe", "manual"]).optional(),
    checkedAt: TimestampSchema,
  })
  .refine(
    (claim) =>
      claim.evidence !== "sourced" || (claim.sourceId !== undefined && claim.quote !== undefined),
    { message: "a sourced claim needs a sourceId and a quote", path: ["evidence"] },
  )
  .refine((claim) => (claim.evidence === "tested") === (claim.testedBy !== undefined), {
    message: "testedBy is set exactly when evidence is tested",
    path: ["testedBy"],
  });

// A screenshot from an official documentation page. Served through this site's own
// image route, so the url is fetched server-side and never hotlinked.
export const ImageSchema = z.strictObject({
  id: IdSchema,
  url: z.url({ protocol: /^https$/ }),
  alt: TextSchema,
  sourceId: IdSchema,
});

export const MAX_IMAGES_PER_STEP = 2;

export const ToolInputSchema = z.strictObject({
  name: TextSchema,
  type: TextSchema,
  required: z.boolean(),
});

// A Composio tool, as listed by the Composio API. Third-party text: rendered as plain
// text only and never sent to the model.
export const ComposioToolSchema = z.strictObject({
  slug: TextSchema,
  name: TextSchema,
  description: z.string(),
  scopes: z.array(z.string()),
  inputs: z.array(ToolInputSchema),
});

export const ComposioToolkitSchema = z.strictObject({
  slug: TextSchema,
  authSchemes: z.array(z.string()),
  managedAuth: z.boolean(),
  tools: z.array(ComposioToolSchema),
  checkedAt: TimestampSchema,
});

export const StepSchema = z.strictObject({
  id: IdSchema,
  title: TextSchema,
  detail: TextSchema,
  actor: ActorSchema,
  effortMinutes: z.number().nonnegative().optional(),
  url: WebUrlSchema.optional(),
  claimIds: z.array(IdSchema),
  imageIds: z.array(IdSchema).max(MAX_IMAGES_PER_STEP).default([]),
});

export const RequirementSchema = z.strictObject({
  id: IdSchema,
  item: TextSchema,
  requiredFor: z.enum(["dev", "production"]),
  claimIds: z.array(IdSchema),
});

export const GotchaSchema = z.strictObject({
  id: IdSchema,
  title: TextSchema,
  detail: TextSchema,
  claimIds: z.array(IdSchema),
});

export const ProbeSchema = z.strictObject({
  id: IdSchema,
  name: z.enum(["docs_reachable", "oidc_discovery", "authorize_endpoint", "composio_managed"]),
  target: TextSchema,
  ok: z.boolean(),
  observation: z.string(),
  ranAt: TimestampSchema,
});

export const DIFFICULTY_LABELS = {
  1: "Instant",
  2: "Easy",
  3: "Moderate",
  4: "Hard",
  5: "Gated",
} as const;

export const DifficultySchema = z.literal([1, 2, 3, 4, 5]);
export const DifficultyLabelSchema = z.enum(["Instant", "Easy", "Moderate", "Hard", "Gated"]);

export const SummarySchema = z
  .strictObject({
    verdict: TextSchema,
    difficulty: DifficultySchema,
    difficultyLabel: DifficultyLabelSchema,
    difficultyReasons: z.array(TextSchema),
    devTime: DurationSchema,
    productionTime: DurationSchema,
    reviewRequired: z.boolean().nullable(),
    composioManaged: z.boolean().nullable(),
  })
  .refine((summary) => DIFFICULTY_LABELS[summary.difficulty] === summary.difficultyLabel, {
    message: "difficultyLabel must match difficulty",
    path: ["difficultyLabel"],
  });

export const OAuthDetailsSchema = z.strictObject({
  authorizeUrl: WebUrlSchema.optional(),
  tokenUrl: WebUrlSchema.optional(),
  pkce: z.boolean().nullable(),
  refreshTokens: z.boolean().nullable(),
  tokenLifetime: TextSchema.optional(),
  scopesDocUrl: WebUrlSchema.optional(),
  redirectUriRules: TextSchema.optional(),
  claimIds: z.array(IdSchema),
});

export const AppSchema = z.strictObject({
  name: TextSchema,
  slug: SlugSchema,
  website: WebUrlSchema,
  developerDocsUrl: WebUrlSchema.optional(),
});

export const GuideMetaSchema = z.strictObject({
  mode: z.enum(["curated", "generated"]),
  generatedAt: TimestampSchema,
  model: TextSchema,
  humanVerified: z.boolean(),
});

export const GuideSchema = z.strictObject({
  version: z.literal(1),
  app: AppSchema,
  summary: SummarySchema,
  oauth: OAuthDetailsSchema,
  devTrack: z.array(StepSchema),
  productionTrack: z.array(StepSchema),
  requirements: z.array(RequirementSchema),
  gotchas: z.array(GotchaSchema),
  uncertainties: z.array(TextSchema),
  claims: z.array(ClaimSchema),
  sources: z.array(SourceSchema),
  images: z.array(ImageSchema).default([]),
  composio: ComposioToolkitSchema.nullable().default(null),
  probes: z.array(ProbeSchema),
  meta: GuideMetaSchema,
});

export type Evidence = z.infer<typeof EvidenceSchema>;
export type Actor = z.infer<typeof ActorSchema>;
export type Duration = z.infer<typeof DurationSchema>;
export type Source = z.infer<typeof SourceSchema>;
export type Claim = z.infer<typeof ClaimSchema>;
export type Step = z.infer<typeof StepSchema>;
export type GuideImage = z.infer<typeof ImageSchema>;
export type ComposioTool = z.infer<typeof ComposioToolSchema>;
export type ComposioToolkit = z.infer<typeof ComposioToolkitSchema>;
export type Requirement = z.infer<typeof RequirementSchema>;
export type Gotcha = z.infer<typeof GotchaSchema>;
export type Probe = z.infer<typeof ProbeSchema>;
export type Difficulty = z.infer<typeof DifficultySchema>;
export type DifficultyLabel = z.infer<typeof DifficultyLabelSchema>;
export type Summary = z.infer<typeof SummarySchema>;
export type OAuthDetails = z.infer<typeof OAuthDetailsSchema>;
export type GuideApp = z.infer<typeof AppSchema>;
export type GuideMeta = z.infer<typeof GuideMetaSchema>;
export type Guide = z.infer<typeof GuideSchema>;

export const RubricGateSchema = z.enum([
  "productionReview",
  "businessVerification",
  "securityAssessment",
  "noSelfServe",
  "marketplaceLimits",
]);

// A person tried a step or checked a claim hands-on: the only route to "tested".
const CheckEntrySchema = z
  .strictObject({
    claimId: IdSchema.optional(),
    stepId: IdSchema.optional(),
    observed: TextSchema,
    matches: z.boolean(),
    correction: TextSchema.optional(),
  })
  .refine((entry) => (entry.claimId === undefined) !== (entry.stepId === undefined), {
    message: "an entry targets exactly one of claimId or stepId",
    path: ["claimId"],
  });

// A person found a fact the pipeline missed. It counts as sourced only if the quote
// is found on the fetched official page; a gate is scored only then.
const FindingEntrySchema = z.strictObject({
  title: TextSchema,
  finding: TextSchema,
  sourceUrl: z.url({ protocol: /^https$/ }),
  quote: TextSchema,
  gate: RubricGateSchema.optional(),
  // Each entry lists words that together identify an open question this finding
  // answers; a question containing all of them is removed once the finding is sourced.
  answers: z.array(z.array(TextSchema).min(1)).optional(),
});

// A person judged that a quote does not support what the pipeline used it for.
// It can only lower evidence: matching claims become unverified.
const RejectEntrySchema = z.strictObject({
  rejectsQuote: TextSchema,
  reason: TextSchema,
});

const VerificationEntrySchema = z.union([FindingEntrySchema, RejectEntrySchema, CheckEntrySchema]);

export const VerificationRecordSchema = z.strictObject({
  slug: SlugSchema,
  verifiedBy: TextSchema,
  date: z.union([TimestampSchema, z.iso.date()]),
  entries: z.array(VerificationEntrySchema),
});

export type VerificationRecord = z.infer<typeof VerificationRecordSchema>;
export type VerificationEntry = VerificationRecord["entries"][number];
export type RubricGate = z.infer<typeof RubricGateSchema>;
