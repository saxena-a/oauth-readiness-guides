import "server-only";
import { z } from "zod";

const EnvSchema = z.object({
  AWS_REGION: z.string().min(1),
  AWS_ACCESS_KEY_ID: z.string().min(1),
  AWS_SECRET_ACCESS_KEY: z.string().min(1),
  BEDROCK_MODEL_ID: z.string().min(1),
  TAVILY_API_KEY: z.string().min(1),
  UPSTASH_REDIS_REST_URL: z.url({ protocol: /^https$/ }),
  UPSTASH_REDIS_REST_TOKEN: z.string().min(1),
  COMPOSIO_API_KEY: z.string().min(1).optional(),
  RATE_LIMIT_PER_HOUR: z.coerce.number().int().min(1).default(5),
});

export type Env = z.infer<typeof EnvSchema>;

let parsedEnv: Env | undefined;

// Parsed lazily so `next build` does not require runtime secrets.
export function getEnv(): Env {
  if (parsedEnv !== undefined) return parsedEnv;

  const result = EnvSchema.safeParse(withoutEmptyValues(process.env));
  if (!result.success) {
    const names = [...new Set(result.error.issues.map((issue) => String(issue.path[0])))];
    throw new Error(`Invalid or missing environment variables: ${names.join(", ")}`);
  }

  parsedEnv = result.data;
  return parsedEnv;
}

// Empty strings in .env files mean "unset", so optional defaults still apply.
function withoutEmptyValues(source: NodeJS.ProcessEnv): Record<string, string> {
  return Object.fromEntries(
    Object.entries(source).filter(
      (entry): entry is [string, string] => entry[1] !== undefined && entry[1] !== "",
    ),
  );
}
