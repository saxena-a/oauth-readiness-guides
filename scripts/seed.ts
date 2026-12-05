import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { format, resolveConfig } from "prettier";
import { formatBasis, formatDuration, PROBE_LABELS } from "@/lib/format";
import { err, ok, type Result } from "@/lib/result";
import type { Guide } from "@/lib/schema";
import { runPipeline } from "@/server/pipeline";

// SPEC section 4 demo set.
const DEMO_SET = ["GitHub", "Notion", "HubSpot", "Slack", "Google (Gmail)", "Microsoft (Outlook)"];

const GUIDES_DIR = path.join(process.cwd(), "data", "guides");

// Spaces out model calls so free-tier per-minute limits recover between apps.
const PAUSE_BETWEEN_APPS_MS = 10_000;

async function main(): Promise<number> {
  const requested = process.argv.slice(2);
  const inputs = requested.length > 0 ? requested : DEMO_SET;
  const failed: string[] = [];

  for (const [index, input] of inputs.entries()) {
    if (index > 0) {
      console.log(`\nWaiting ${PAUSE_BETWEEN_APPS_MS / 1000} s before the next app.`);
      await new Promise((resolve) => setTimeout(resolve, PAUSE_BETWEEN_APPS_MS));
    }
    console.log(`\n=== ${input} ===`);
    const guide = await seedOne(input);
    if (guide === null) {
      failed.push(input);
      continue;
    }
    printReport(guide);
  }

  console.log(`\nSeeded ${inputs.length - failed.length} of ${inputs.length} guides.`);
  if (failed.length > 0) console.log(`Failed: ${failed.join(", ")}`);
  return failed.length === 0 ? 0 : 1;
}

async function seedOne(input: string): Promise<Guide | null> {
  const written: { guide: Guide | null } = { guide: null };
  const started = Date.now();

  for await (const event of runPipeline(input, {
    mode: "curated",
    reuseExisting: false,
    rateLimit: "patient",
    save: async (guide) => {
      const result = await writeCurated(guide);
      if (result.ok) written.guide = guide;
      return result;
    },
  })) {
    const elapsed = `${((Date.now() - started) / 1000).toFixed(0).padStart(3)}s`;
    if (event.type === "stage" && event.status !== "start") {
      console.log(`${elapsed} ${event.stage} ${event.status}: ${event.detail}`);
    }
    if (event.type === "error") console.log(`${elapsed} error: ${event.message}`);
  }
  return written.guide;
}

async function writeCurated(guide: Guide): Promise<Result<void, "write_failed">> {
  const file = path.join(GUIDES_DIR, `${guide.app.slug}.json`);
  try {
    await mkdir(GUIDES_DIR, { recursive: true });
    const config = await resolveConfig(file);
    const json = await format(JSON.stringify(guide), { ...config, filepath: file });
    await writeFile(file, json, "utf8");
    return ok(undefined);
  } catch (error) {
    console.error(`could not write ${file}`, error);
    return err("write_failed");
  }
}

function printReport(guide: Guide): void {
  const { summary } = guide;
  const count = (evidence: Guide["claims"][number]["evidence"]) =>
    guide.claims.filter((claim) => claim.evidence === evidence).length;
  const failedProbes = guide.probes.filter((probe) => !probe.ok);

  console.log(`\n${guide.app.name} (${guide.app.slug}) -> data/guides/${guide.app.slug}.json`);
  console.log(`Model: ${guide.meta.model}`);
  console.log(`Difficulty: ${summary.difficulty} ${summary.difficultyLabel}`);
  for (const reason of summary.difficultyReasons) console.log(`  - ${reason}`);
  if (summary.difficultyReasons.length === 0) console.log("  - no rubric increments");
  console.log(`Dev time: ${formatDuration(summary.devTime)} (${formatBasis(summary.devTime)})`);
  console.log(
    `Production time: ${formatDuration(summary.productionTime)} (${formatBasis(summary.productionTime)})`,
  );
  console.log(
    `Claims: tested ${count("tested")}, sourced ${count("sourced")}, unverified ${count("unverified")}`,
  );
  console.log(`Failed probes: ${failedProbes.length === 0 ? "none" : ""}`);
  for (const probe of failedProbes) {
    console.log(`  - ${PROBE_LABELS[probe.name]} ${probe.target}: ${probe.observation}`);
  }
  console.log(`Uncertainties: ${guide.uncertainties.length === 0 ? "none" : ""}`);
  for (const uncertainty of guide.uncertainties) console.log(`  - ${uncertainty}`);
}

main().then((code) => {
  process.exitCode = code;
});
