"use client";

import { useEffect, useState } from "react";
import { ConfidenceBar } from "@/components/ConfidenceBar";
import { formatPercent } from "@/lib/format";
import type { Evidence, Hypothesis, HypothesisStatus } from "@/types/investigation";

const STATUS_LABEL: Record<HypothesisStatus, string> = {
  possible: "Possible",
  investigating: "Investigating",
  supported: "Supported",
  conflicted: "Conflicted",
  rejected: "Rejected by verification",
  verified: "Verified",
};

function useAnimatedConfidence(value: number): number {
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    const start = display;
    const delta = value - start;
    if (delta === 0) {
      return;
    }
    const duration = 700;
    const started = performance.now();
    let frame = 0;
    const tick = (time: number) => {
      const progress = Math.min(1, (time - started) / duration);
      setDisplay(Math.round(start + delta * progress));
      if (progress < 1) {
        frame = requestAnimationFrame(tick);
      }
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  return display;
}

export function HypothesisCard({
  hypothesis,
  evidence = [],
}: {
  hypothesis: Hypothesis;
  evidence?: Evidence[];
}) {
  const confidence = useAnimatedConfidence(hypothesis.confidence);
  const linked = evidence.filter(
    (item) =>
      item.hypothesisIds?.includes(hypothesis.id) || item.hypothesisId === hypothesis.id,
  );
  const supporting =
    linked.length > 0
      ? linked.filter((item) => item.evidenceRelationship === "supporting").length
      : hypothesis.supportingEvidenceIds.length;
  const conflicting =
    linked.length > 0
      ? linked.filter((item) => item.evidenceRelationship === "conflicting").length
      : hypothesis.conflictingEvidenceIds.length;
  const tone =
    hypothesis.status === "verified" || hypothesis.status === "supported"
      ? "text-[var(--rl-green)]"
      : hypothesis.status === "rejected"
        ? "text-[var(--rl-red)]"
        : hypothesis.status === "conflicted"
          ? "text-[var(--rl-amber)]"
          : "text-[var(--rl-muted)]";
  const history =
    hypothesis.confidenceHistory && hypothesis.confidenceHistory.length > 0
      ? hypothesis.confidenceHistory
      : [
          {
            value: hypothesis.initialConfidence || hypothesis.confidence,
            stage: "initial" as const,
            label: "Initial hypothesis",
            at: "",
          },
        ];

  return (
    <article className={`rl-panel rl-enter p-3.5 ${hypothesis.status === "rejected" ? "opacity-70" : ""}`}>
      <div className="mb-2 flex items-start justify-between gap-3">
        <h3 className="text-[13px] font-medium leading-5 text-[var(--rl-text)]">
          <span className="mr-2 font-mono text-[11px] text-[var(--rl-faint)]">{hypothesis.id}</span>
          {hypothesis.title}
        </h3>
        <span className="font-mono text-[12px] text-[var(--rl-text)]">
          {formatPercent(confidence)}
        </span>
      </div>
      <p className="mb-3 text-[12px] leading-5 text-[var(--rl-muted)]">
        {hypothesis.description}
      </p>
      <ConfidenceBar value={confidence} />
      {history.length > 1 ? (
        <div className="mt-3">
          <p className="rl-kicker mb-2">Hypothesis confidence</p>
          <div className="flex flex-wrap items-center gap-2 font-mono text-[12px]">
            {history.map((point, index) => (
              <span key={`${point.stage}-${index}`} className="flex items-center gap-2">
                {index > 0 ? <span className="text-[var(--rl-faint)]">→</span> : null}
                <span>{point.value}%</span>
              </span>
            ))}
          </div>
          <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[10px] tracking-[0.12em] uppercase text-[var(--rl-faint)]">
            {history.map((point, index) => (
              <span key={`${point.label}-${index}`}>{point.label}</span>
            ))}
          </div>
        </div>
      ) : null}
      {hypothesis.reasoning && hypothesis.status === "rejected" ? (
        <p className="mt-3 text-[12px] leading-5 text-[var(--rl-muted)]">{hypothesis.reasoning}</p>
      ) : null}
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[var(--rl-faint)]">
        <span>Supporting evidence: {supporting}</span>
        <span>Conflicting evidence: {conflicting}</span>
      </div>
      <div className={`mt-2 text-[10px] font-medium tracking-[0.14em] uppercase ${tone}`}>
        {STATUS_LABEL[hypothesis.status]}
      </div>
    </article>
  );
}
