import "server-only";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import type { z } from "zod";

// Committed data files are part of the build: an invalid one is a programmer error.
export async function readJsonFile<T>(file: string, schema: z.ZodType<T>): Promise<T | null> {
  const content = await readOptional(file);
  if (content === null) return null;
  const parsed = schema.safeParse(JSON.parse(content));
  if (!parsed.success) {
    throw new Error(`Invalid data file ${file}: ${parsed.error.message}`);
  }
  return parsed.data;
}

export async function listJsonFiles(directory: string): Promise<string[]> {
  const entries = await readdir(directory).catch((error: unknown) => {
    if (isMissing(error)) return [];
    throw error;
  });
  return entries
    .filter((entry) => entry.endsWith(".json"))
    .map((entry) => path.join(directory, entry));
}

export function dataPath(...segments: string[]): string {
  return path.join(process.cwd(), "data", ...segments);
}

async function readOptional(file: string): Promise<string | null> {
  try {
    return await readFile(file, "utf8");
  } catch (error) {
    if (isMissing(error)) return null;
    throw error;
  }
}

function isMissing(error: unknown): boolean {
  return error instanceof Error && "code" in error && error.code === "ENOENT";
}
