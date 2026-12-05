import "server-only";
import { z } from "zod";

const optional = z.string().min(1).optional();

const EnvSchema = z
  .object({
    PRIMARY_PROVIDER: z.enum(["gemini", "nvidia"]).default("gemini"),
    GOOGLE_GENERATIVE_AI_API_KEY: optional,
    GEMINI_MODEL_ID: optional,
    GEMINI_LIGHT_MODEL_ID: optional,
    NVIDIA_API_KEY: optional,
    NVIDIA_MODEL_ID: optional,
    TAVILY_API_KEY: z.string().min(1),
    UPSTASH_REDIS_REST_URL: z.url({ protocol: /^https$/ }),
    UPSTASH_REDIS_REST_TOKEN: z.string().min(1),
    COMPOSIO_API_KEY: optional,
    RATE_LIMIT_PER_HOUR: z.coerce.number().int().min(1).default(5),
  })
  .superRefine((env, ctx) => {
    const require = (name: keyof typeof env, reason: string) => {
      if (env[name] === undefined) ctx.addIssue({ code: "custom", path: [name], message: reason });
    };
    if (env.PRIMARY_PROVIDER === "gemini" || env.GOOGLE_GENERATIVE_AI_API_KEY !== undefined) {
      require("GOOGLE_GENERATIVE_AI_API_KEY", "required for Gemini");
      require("GEMINI_MODEL_ID", "required for Gemini");
    }
    if (env.PRIMARY_PROVIDER === "nvidia" || env.NVIDIA_API_KEY !== undefined) {
      require("NVIDIA_API_KEY", "required for NVIDIA NIM");
      require("NVIDIA_MODEL_ID", "required for NVIDIA NIM");
    }
  });

export type Env = z.infer<typeof EnvSchema>;

let parsedEnv: Env | undefined;

// Parsed lazily so `next build` does not require runtime secrets.
export function getEnv(): Env {
  parsedEnv ??= parseEnv(process.env);
  return parsedEnv;
}

export function parseEnv(source: Readonly<Record<string, string | undefined>>): Env {
  const result = EnvSchema.safeParse(withoutEmptyValues(source));
  if (!result.success) {
    const names = [...new Set(result.error.issues.map((issue) => String(issue.path[0])))];
    throw new Error(`Invalid or missing environment variables: ${names.join(", ")}`);
  }
  return result.data;
}

// Empty strings in .env files mean "unset", so optional defaults still apply.
function withoutEmptyValues(
  source: Readonly<Record<string, string | undefined>>,
): Record<string, string> {
  return Object.fromEntries(
    Object.entries(source).filter(
      (entry): entry is [string, string] => entry[1] !== undefined && entry[1] !== "",
    ),
  );
}
