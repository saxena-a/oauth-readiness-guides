import type { Guide } from "@/lib/schema";
import { runPipeline } from "@/server/pipeline";
import { getGuide } from "@/server/store/guides";

async function main(): Promise<number> {
  const input = process.argv.slice(2).join(" ");
  if (input.trim() === "") {
    console.error("Usage: pnpm generate <app name or website>");
    return 1;
  }

  const started = Date.now();
  let slug: string | null = null;
  for await (const event of runPipeline(input)) {
    const elapsed = ((Date.now() - started) / 1000).toFixed(1).padStart(5);
    console.log(`${elapsed}s ${JSON.stringify(event)}`);
    if (event.type === "done") slug = event.slug;
  }
  if (slug === null) return 1;

  const stored = await getGuide(slug);
  if (!stored.ok || stored.value === null) {
    console.error("The guide was not found after generation.");
    return 1;
  }
  printReport(stored.value);
  return 0;
}

function printReport(guide: Guide): void {
  const evidence = Object.fromEntries(
    (["tested", "sourced", "unverified"] as const).map((level) => [
      level,
      guide.claims.filter((claim) => claim.evidence === level).length,
    ]),
  );

  console.log("\nSummary");
  console.log(
    JSON.stringify({ app: guide.app, summary: guide.summary, meta: guide.meta }, null, 2),
  );
  console.log("\nDifficulty reasons");
  console.log(
    guide.summary.difficultyReasons.map((reason) => `- ${reason}`).join("\n") || "- none",
  );
  console.log("\nClaim evidence counts");
  console.log(JSON.stringify(evidence));
  console.log("\nProbes");
  for (const probe of guide.probes) {
    console.log(`- ${probe.ok ? "ok  " : "fail"} ${probe.name} ${probe.target}`);
    console.log(`       ${probe.observation}`);
  }
}

main().then((code) => {
  process.exitCode = code;
});
