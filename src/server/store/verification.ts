import "server-only";
import { VerificationRecordSchema, type VerificationRecord } from "@/lib/schema";
import { dataPath, readJsonFile } from "./json-files";

export async function loadVerificationRecord(slug: string): Promise<VerificationRecord | null> {
  const record = await readJsonFile(
    dataPath("verification", `${slug}.json`),
    VerificationRecordSchema,
  );
  if (record !== null && record.slug !== slug) {
    throw new Error(`Verification record for ${slug} declares slug ${record.slug}`);
  }
  return record;
}
