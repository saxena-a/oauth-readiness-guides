import { ACTOR_LABELS, EVIDENCE_LABELS } from "@/lib/format";
import type { Actor, Difficulty, DifficultyLabel, Evidence, GuideMeta } from "@/lib/schema";
import { Badge, type BadgeTone } from "./badge";

const DIFFICULTY_TONES: Record<Difficulty, BadgeTone> = {
  1: "good",
  2: "good",
  3: "info",
  4: "warn",
  5: "bad",
};

const EVIDENCE_TONES: Record<Evidence, BadgeTone> = {
  tested: "good",
  sourced: "info",
  unverified: "warn",
};

export function DifficultyBadge({
  difficulty,
  label,
}: {
  difficulty: Difficulty;
  label: DifficultyLabel;
}) {
  return (
    <Badge tone={DIFFICULTY_TONES[difficulty]}>
      {label}
      <span className="sr-only">, difficulty</span> {difficulty}/5
    </Badge>
  );
}

export function EvidenceBadge({ evidence }: { evidence: Evidence }) {
  return <Badge tone={EVIDENCE_TONES[evidence]}>{EVIDENCE_LABELS[evidence]}</Badge>;
}

export function ActorBadge({ actor }: { actor: Actor }) {
  return <Badge>{ACTOR_LABELS[actor]}</Badge>;
}

export function ModeBadge({ meta }: { meta: GuideMeta }) {
  return (
    <>
      <Badge tone={meta.mode === "curated" ? "info" : "neutral"}>
        {meta.mode === "curated" ? "Curated" : "Generated"}
      </Badge>
      {meta.humanVerified ? <Badge tone="good">Human verified</Badge> : null}
    </>
  );
}
