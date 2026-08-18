"use client";

import { useState } from "react";
import { EvidenceCard } from "@/components/EvidenceCard";
import { InvestigationGraph } from "@/components/InvestigationGraph";
import { buildReportText } from "@/lib/investigation/report";
import { formatDuration, formatPercent } from "@/lib/format";
import type { InvestigationState } from "@/types/investigation";

export function RootCauseReport({
  state,
  onReset,
}: {
  state: InvestigationState;
  onReset: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const root = state.rootCause;
  if (!root) {
    return null;
  }

  const supporting = state.evidence.filter(
    (item) => !item.suppressed && item.evidenceRelationship === "supporting",
  );
  const shownEvidence = supporting.length > 0 ? supporting : state.evidence.filter((item) => !item.suppressed).slice(0, 4);
  const experiment =
    [...state.experiments].reverse().find((item) => item.outcome === "SUPPORTED") ??
    [...state.experiments].reverse().find((item) => item.status === "completed") ??
    state.experiments[state.experiments.length - 1];
  const winner = state.hypotheses.find((item) => item.status === "verified") ??
    state.hypotheses.find((item) => item.id === root.hypothesisId);

  async function copyReport() {
    try {
      await navigator.clipboard.writeText(buildReportText(state));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }

  return (
    <section className="rl-scroll min-h-0 overflow-y-auto pr-1" aria-labelledby="report-heading">
      <p className="rl-kicker mb-3 text-[var(--rl-green)]">Root cause verified</p>
      <h2 id="report-heading" className="text-[28px] leading-8 tracking-[-0.04em]">
        {root.title}
      </h2>
      <p className="mt-2 font-mono text-[14px] text-[var(--rl-muted)]">
        {formatPercent(root.confidence)} confidence
      </p>

      {winner && (winner.confidenceHistory?.length ?? 0) > 1 ? (
        <div className="mt-5">
          <p className="rl-kicker mb-2">Hypothesis confidence</p>
          <div className="flex flex-wrap items-center gap-2 font-mono text-[13px]">
            {(winner.confidenceHistory ?? []).map((point, index) => (
              <span key={`${point.stage}-${index}`} className="flex items-center gap-2">
                {index > 0 ? <span className="text-[var(--rl-faint)]">↓</span> : null}
                <span>{point.value}%</span>
              </span>
            ))}
          </div>
          <div className="mt-1 flex flex-wrap gap-x-3 text-[10px] tracking-[0.12em] uppercase text-[var(--rl-faint)]">
            {(winner.confidenceHistory ?? []).map((point) => (
              <span key={point.label}>{point.label}</span>
            ))}
          </div>
        </div>
      ) : null}

      <div className="mt-8 space-y-7">
        <InvestigationGraph state={state} />

        <section>
          <h3 className="rl-kicker mb-2">What happened</h3>
          <p className="text-[14px] leading-6 text-[var(--rl-text)]">{root.whatHappened}</p>
        </section>

        {root.trigger ? (
          <section>
            <h3 className="rl-kicker mb-2">Trigger</h3>
            <p className="text-[14px] leading-6">{root.trigger}</p>
          </section>
        ) : null}

        {root.impact ? (
          <section>
            <h3 className="rl-kicker mb-2">Impact</h3>
            <p className="text-[14px] leading-6">{root.impact}</p>
          </section>
        ) : null}

        <section>
          <h3 className="rl-kicker mb-2">User-provided facts</h3>
          <ul className="space-y-2">
            {(root.userFacts && root.userFacts.length > 0
              ? root.userFacts
              : state.messages.filter((message) => message.role === "user").map((message) => message.content)
            ).map((item) => (
              <li key={item} className="text-[14px] leading-6 text-[var(--rl-text)]">
                {item}
              </li>
            ))}
          </ul>
        </section>

        <section>
          <h3 className="rl-kicker mb-2">External evidence</h3>
          <ul className="space-y-2">
            {(root.externalEvidence && root.externalEvidence.length > 0
              ? root.externalEvidence
              : shownEvidence.map((item) => item.title)
            ).map((item) => (
              <li key={item} className="text-[14px] leading-6 text-[var(--rl-text)]">
                {item}
              </li>
            ))}
          </ul>
        </section>

        {experiment ? (
          <section>
            <h3 className="rl-kicker mb-2">Verification</h3>
            <p className="text-[14px] leading-6">Test performed: {experiment.title}</p>
            <p className="mt-2 text-[14px] leading-6 text-[var(--rl-muted)]">
              Expected: {experiment.expectedResult}
            </p>
            <p className="mt-2 text-[14px] leading-6">
              Observed: {experiment.actualResult || root.verificationSummary || "Not recorded"}
            </p>
            <p className="mt-2 text-[13px] tracking-[0.12em] uppercase text-[var(--rl-green)]">
              Result: {experiment.status}
            </p>
          </section>
        ) : root.verificationSummary ? (
          <section>
            <h3 className="rl-kicker mb-2">Verification</h3>
            <p className="text-[14px] leading-6">{root.verificationSummary}</p>
          </section>
        ) : null}

        {root.inference && root.inference.length > 0 ? (
          <section>
            <h3 className="rl-kicker mb-2">Inference</h3>
            <ul className="space-y-2">
              {root.inference.map((item) => (
                <li key={item} className="text-[14px] leading-6">
                  {item}
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <section>
          <h3 className="rl-kicker mb-2">Why RootLens believes this</h3>
          <ul className="space-y-2">
            {root.whyBelieved.map((item) => (
              <li key={item} className="text-[14px] leading-6 text-[var(--rl-text)]">
                {item}
              </li>
            ))}
          </ul>
        </section>

        <section>
          <h3 className="rl-kicker mb-3">Evidence</h3>
          <div className="space-y-2">
            {shownEvidence.map((item) => (
              <EvidenceCard key={item.id} evidence={item} />
            ))}
          </div>
        </section>

        <section>
          <h3 className="rl-kicker mb-2">Recommended fix</h3>
          <p className="text-[14px] leading-6">{root.recommendedFix}</p>
        </section>

        <section>
          <h3 className="rl-kicker mb-2">Next steps</h3>
          <ol className="space-y-2">
            {root.nextSteps.map((item, index) => (
              <li key={item} className="text-[14px] leading-6">
                {index + 1}. {item}
              </li>
            ))}
          </ol>
        </section>

        <section className="border-t border-[var(--rl-border)] pt-5">
          <h3 className="rl-kicker mb-3">Investigation metrics</h3>
          <p className="text-[13px] text-[var(--rl-muted)]">
            Investigation completed in {formatDuration(state.metrics.duration)}
          </p>
          <dl className="mt-3 grid grid-cols-2 gap-3 text-[13px] sm:grid-cols-4">
            <div>
              <dt className="text-[var(--rl-faint)]">Questions</dt>
              <dd className="font-mono">{state.metrics.questionsAsked}</dd>
            </div>
            <div>
              <dt className="text-[var(--rl-faint)]">Hypotheses</dt>
              <dd className="font-mono">{state.metrics.hypothesesTested}</dd>
            </div>
            <div>
              <dt className="text-[var(--rl-faint)]">Evidence</dt>
              <dd className="font-mono">{state.metrics.evidenceReviewed}</dd>
            </div>
            <div>
              <dt className="text-[var(--rl-faint)]">Verification tests</dt>
              <dd className="font-mono">{state.metrics.verificationTests}</dd>
            </div>
          </dl>
        </section>
      </div>

      <div className="mt-8 flex flex-wrap gap-2">
        <button type="button" className="rl-btn rl-btn-primary" onClick={() => void copyReport()}>
          {copied ? "Copied" : "Copy report"}
        </button>
        <button type="button" className="rl-btn rl-btn-ghost" onClick={onReset}>
          Start new investigation
        </button>
      </div>
    </section>
  );
}
