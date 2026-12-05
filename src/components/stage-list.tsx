import { PIPELINE_STAGES, type PipelineStage } from "@/lib/pipeline-events";

export type StageStatus = "waiting" | "start" | "done" | "error";
export type StageState = { status: StageStatus; detail: string };

const STAGE_LABELS: Record<PipelineStage, string> = {
  resolve: "Identify app",
  research: "Research docs",
  extract: "Write guide",
  probe: "Probe endpoints",
  verify: "Verify quotes",
  score: "Score",
  save: "Save",
};

const STATUS_TEXT: Record<StageStatus, string> = {
  waiting: "waiting",
  start: "in progress",
  done: "done",
  error: "failed",
};

export function StageList({ stages }: { stages: Readonly<Record<PipelineStage, StageState>> }) {
  return (
    <ol className="divide-y divide-zinc-100 rounded-2xl border border-zinc-200 bg-white">
      {PIPELINE_STAGES.map((stage) => {
        const state = stages[stage];
        return (
          <li key={stage} className="flex items-center gap-3 px-5 py-3">
            <StatusIcon status={state.status} />
            <span
              className={`text-sm ${state.status === "waiting" ? "text-zinc-400" : "font-medium text-zinc-900"}`}
            >
              {STAGE_LABELS[stage]}
              <span className="sr-only">, {STATUS_TEXT[state.status]}</span>
            </span>
            {state.detail && state.status !== "start" ? (
              <span className="ml-auto truncate text-xs text-zinc-500">{state.detail}</span>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}

function StatusIcon({ status }: { status: StageStatus }) {
  const base = "flex size-5 shrink-0 items-center justify-center rounded-full text-[11px]";
  if (status === "start") {
    return (
      <span
        aria-hidden="true"
        className={`${base} border-2 border-zinc-200 border-t-zinc-900 motion-safe:animate-spin`}
      />
    );
  }
  const variants = {
    waiting: ["border border-zinc-200", ""],
    done: ["bg-zinc-900 text-white", "✓"],
    error: ["bg-rose-600 text-white", "!"],
  } as const;
  const [className, symbol] = variants[status];
  return (
    <span aria-hidden="true" className={`${base} ${className}`}>
      {symbol}
    </span>
  );
}
