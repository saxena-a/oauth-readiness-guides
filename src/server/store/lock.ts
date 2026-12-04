import "server-only";
import { randomUUID } from "node:crypto";
import { err, ok, type Result } from "@/lib/result";
import { getRedis } from "./redis";

export type Lock = { key: string; token: string };
export type LockError = "unavailable";

const LOCK_TTL_SECONDS = 120;

// Deletes the lock only if this run still owns it, so an expired lock that another
// run has since acquired is never released by mistake.
const RELEASE_SCRIPT = `if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("del", KEYS[1]) else return 0 end`;

export async function acquireLock(slug: string): Promise<Result<Lock | null, LockError>> {
  const lock = { key: `lock:${slug}`, token: randomUUID() };
  const redis = getRedis();
  try {
    const acquired = await redis.set(lock.key, lock.token, { nx: true, ex: LOCK_TTL_SECONDS });
    return ok(acquired === "OK" ? lock : null);
  } catch (error) {
    console.error("lock acquire failed", error);
    return err("unavailable");
  }
}

export async function releaseLock(lock: Lock): Promise<Result<void, LockError>> {
  const redis = getRedis();
  try {
    await redis.eval(RELEASE_SCRIPT, [lock.key], [lock.token]);
    return ok(undefined);
  } catch (error) {
    console.error("lock release failed", error);
    return err("unavailable");
  }
}
