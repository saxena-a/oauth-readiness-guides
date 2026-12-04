import { PIPELINE_STAGES, type PipelineStage } from "@/lib/pipeline-events";

export type StageStatus = "waiting" | "start" | "done" | "error";
export type StageState = { status: StageStatus; detail: string };

const STAGE_LABELS: Record<PipelineStage, string> = {
  resolve: "Identify the app",
  research: "Research documentation",
  extract: "Extract steps and claims",
  probe: "Probe endpoints",
  verify: "Verify claims against sources",
  score: "Score difficulty",
  save: "Save guide",
};

const STATUS_TEXT: Record<StageStatus, string> = {
  waiting: "Waiting",
  start: "Working",
  done: "Done",
  error: "Failed",
};

export function StageList({ stages }: { stages: Readonly<Record<PipelineStage, StageState>> }) {
  return (
    <ol className="space-y-2">
      {PIPELINE_STAGES.map((stage) => {
        const state = stages[stage];
        return (
          <li
            key={stage}
            className="flex items-start gap-3 rounded-md border border-zinc-200 bg-white p-3"
          >
            <StatusIcon status={state.status} />
            <div className="min-w-0">
              <p className="font-medium text-zinc-900">
                {STAGE_LABELS[stage]}
                <span className="ml-2 text-xs font-normal text-zinc-600">
                  {STATUS_TEXT[state.status]}
                </span>
              </p>
              {state.detail ? (
                <p className="text-sm break-words text-zinc-700">{state.detail}</p>
              ) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function StatusIcon({ status }: { status: StageStatus }) {
  const base = "mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full text-xs";
  if (status === "start") {
    return (
      <span
        aria-hidden="true"
        className={`${base} border-2 border-zinc-300 border-t-zinc-900 motion-safe:animate-spin`}
      />
    );
  }
  const variants = {
    waiting: ["border border-zinc-300 text-zinc-400", "·"],
    done: ["bg-emerald-600 text-white", "✓"],
    error: ["bg-rose-600 text-white", "!"],
  } as const;
  const [className, symbol] = variants[status];
  return (
    <span aria-hidden="true" className={`${base} ${className}`}>
      {symbol}
    </span>
  );
}
