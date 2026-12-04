"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useReducer, useRef } from "react";
import { z } from "zod";
import { PROBE_LABELS } from "@/lib/format";
import type { PipelineEvent, PipelineStage } from "@/lib/pipeline-events";
import { parseEventFrames } from "@/lib/sse";
import { Badge } from "./badge";
import { StageList, type StageState } from "./stage-list";

type Outcome =
  { kind: "running" } | { kind: "done"; slug: string } | { kind: "error"; message: string };

type ViewState = {
  stages: Record<PipelineStage, StageState>;
  sources: { url: string; title: string }[];
  probes: Extract<PipelineEvent, { type: "probe" }>[];
  outcome: Outcome;
};

type Action = PipelineEvent | { type: "failed"; message: string };

const ErrorBodySchema = z.object({ error: z.string() });

const GENERIC_ERROR = "Generation stopped unexpectedly. Try again in a moment.";

const WAITING: StageState = { status: "waiting", detail: "" };

function initialState(): ViewState {
  return {
    stages: {
      resolve: WAITING,
      research: WAITING,
      extract: WAITING,
      probe: WAITING,
      verify: WAITING,
      score: WAITING,
      save: WAITING,
    },
    sources: [],
    probes: [],
    outcome: { kind: "running" },
  };
}

function reduce(state: ViewState, action: Action): ViewState {
  switch (action.type) {
    case "stage":
      return {
        ...state,
        stages: {
          ...state.stages,
          [action.stage]: { status: action.status, detail: action.detail },
        },
      };
    case "source":
      return { ...state, sources: [...state.sources, { url: action.url, title: action.title }] };
    case "probe":
      return { ...state, probes: [...state.probes, action] };
    case "done":
      return { ...state, outcome: { kind: "done", slug: action.slug } };
    case "error":
    case "failed":
      return state.outcome.kind === "error"
        ? state
        : { ...state, outcome: { kind: "error", message: action.message } };
  }
}

async function streamGeneration(input: string, dispatch: (action: Action) => void): Promise<void> {
  const response = await fetch("/api/generate", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ input }),
  });
  if (!response.ok || response.body === null) {
    const body = ErrorBodySchema.safeParse(await response.json().catch(() => null));
    dispatch({ type: "failed", message: body.success ? body.data.error : GENERIC_ERROR });
    return;
  }

  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  let finished = false;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    const parsed = parseEventFrames(buffer + value);
    buffer = parsed.rest;
    for (const event of parsed.events) {
      dispatch(event);
      if (event.type === "done" || event.type === "error") finished = true;
    }
  }
  if (!finished) dispatch({ type: "failed", message: GENERIC_ERROR });
}

export function GenerationView({ input }: { input: string }) {
  const router = useRouter();
  const [state, dispatch] = useReducer(reduce, undefined, initialState);
  const started = useRef(false);
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // Started once per page view: React's development double-mount must not send a
  // second request, which would spend a second unit of the caller's rate limit.
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    streamGeneration(input, dispatch).catch(() =>
      dispatch({ type: "failed", message: GENERIC_ERROR }),
    );
  }, [input]);

  const { outcome } = state;
  useEffect(() => {
    if (outcome.kind === "done" && mounted.current) router.push(`/apps/${outcome.slug}`);
  }, [outcome, router]);

  return (
    <div className="space-y-6">
      <div aria-live="polite" role="status" className="text-sm text-zinc-700">
        {outcome.kind === "running" ? "Generating. This usually takes about a minute." : null}
        {outcome.kind === "done" ? (
          <>
            Guide ready. Opening it now, or{" "}
            <Link href={`/apps/${outcome.slug}`} className="text-sky-800 underline">
              open the guide
            </Link>
            .
          </>
        ) : null}
      </div>
      {outcome.kind === "error" ? (
        <div
          role="alert"
          className="rounded-md border border-rose-300 bg-rose-50 p-4 text-rose-900"
        >
          <p className="font-medium">{outcome.message}</p>
          <Link href="/" className="mt-2 inline-block text-sm underline">
            Back to the library
          </Link>
        </div>
      ) : null}

      <StageList stages={state.stages} />

      <div className="grid gap-6 md:grid-cols-2">
        <section aria-labelledby="sources-heading">
          <h2 id="sources-heading" className="text-sm font-semibold text-zinc-900">
            Sources found ({state.sources.length})
          </h2>
          <ul className="mt-2 space-y-1 text-sm">
            {state.sources.map((source) => (
              <li key={source.url} className="break-words text-zinc-700">
                {source.title}
                <span className="block text-xs break-all text-zinc-500">{source.url}</span>
              </li>
            ))}
          </ul>
        </section>
        <section aria-labelledby="probes-heading">
          <h2 id="probes-heading" className="text-sm font-semibold text-zinc-900">
            Probe results ({state.probes.length})
          </h2>
          <ul className="mt-2 space-y-2 text-sm">
            {state.probes.map((probe, index) => (
              <li key={`${probe.name}-${index}`} className="text-zinc-700">
                <Badge tone={probe.ok ? "good" : "bad"}>{probe.ok ? "Passed" : "Failed"}</Badge>{" "}
                <span className="font-medium">{PROBE_LABELS[probe.name]}</span>
                <span className="block text-xs break-words text-zinc-600">{probe.observation}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
