import "server-only";
import { Redis } from "@upstash/redis";
import { getEnv } from "@/server/env";

let client: Redis | undefined;

export function getRedis(): Redis {
  if (client !== undefined) return client;
  const env = getEnv();
  // Values are parsed with Zod by the callers, never auto-deserialized.
  client = new Redis({
    url: env.UPSTASH_REDIS_REST_URL,
    token: env.UPSTASH_REDIS_REST_TOKEN,
    automaticDeserialization: false,
  });
  return client;
}
