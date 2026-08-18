"use client";

import { useState } from "react";
import { ConfidenceBar } from "@/components/ConfidenceBar";
import { formatPercent } from "@/lib/format";
import {
  activeExperiment,
  latestCompletedExperiment,
  leadingOpenHypothesis,
} from "@/lib/investigation/selectors";
import type { InvestigationState, VerificationExperiment } from "@/types/investigation";

export function VerificationCard({
  state,
  busy,
  onStart,
  onSubmit,
  onInvestigateNext,
}: {
  state: InvestigationState;
  busy?: boolean;
  onStart: (experimentId: string) => void;
  onSubmit: (experimentId: string, actualResult: string) => void;
  onInvestigateNext?: () => void;
}) {
  const experiment = activeExperiment(state);
  const completed = latestCompletedExperiment(state);

  if (experiment) {
    return (
      <ActiveVerification
        experiment={experiment}
        state={state}
        busy={busy}
        onStart={onStart}
        onSubmit={onSubmit}
      />
    );
  }

  if (!completed) {
    return null;
  }

  const hypothesis = state.hypotheses.find((item) => item.id === completed.hypothesisId);
  const nextHypothesis =
    state.hypotheses.find((item) => item.id === completed.nextHypothesisId) ??
    leadingOpenHypothesis(state.hypotheses);
  const rejected = completed.outcome === "REJECTED";

  return (
    <article className="rl-panel p-4">
      <p className={`rl-kicker ${rejected ? "text-[var(--rl-red)]" : "text-[var(--rl-green)]"}`}>
        Result
      </p>
      <h3 className="mt-2 text-[14px] font-medium">{completed.title}</h3>
      <div className="mt-4 space-y-3 text-[13px] leading-6">
        <div>
          <p className="rl-kicker mb-1">Observed</p>
          <p>{completed.actualResult || "Not yet confirmed."}</p>
        </div>
        <div>
          <p className="rl-kicker mb-1">Outcome</p>
          <p className={rejected ? "text-[var(--rl-red)]" : "text-[var(--rl-green)]"}>
            {rejected
              ? "✗ Hypothesis rejected"
              : completed.outcome === "SUPPORTED"
                ? "Hypothesis supported"
                : "Inconclusive"}
          </p>
        </div>
        <p className="font-mono text-[12px]">
          {completed.confidenceBefore}% → {completed.confidenceAfter ?? completed.confidenceBefore}%
        </p>
        {completed.interpretation ? (
          <p className="text-[12px] leading-5 text-[var(--rl-muted)]">{completed.interpretation}</p>
        ) : null}
        {rejected && nextHypothesis && nextHypothesis.id !== hypothesis?.id ? (
          <div className="border-t border-[var(--rl-border)] pt-3">
            <p className="rl-kicker mb-1">Next investigation</p>
            <p>{nextHypothesis.id}: {nextHypothesis.title}</p>
            {onInvestigateNext ? (
              <button
                type="button"
                className="rl-btn rl-btn-primary mt-3"
                onClick={onInvestigateNext}
                disabled={busy}
              >
                Investigate next hypothesis
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </article>
  );
}

function ActiveVerification({
  experiment,
  state,
  busy,
  onStart,
  onSubmit,
}: {
  experiment: VerificationExperiment;
  state: InvestigationState;
  busy?: boolean;
  onStart: (experimentId: string) => void;
  onSubmit: (experimentId: string, actualResult: string) => void;
}) {
  const [result, setResult] = useState("");
  const hypothesis =
    state.hypotheses.find((item) => item.id === experiment.hypothesisId) ??
    leadingOpenHypothesis(state.hypotheses);
  const running = experiment.status === "running" || state.status === "VERIFICATION_IN_PROGRESS";

  return (
    <article className="rl-panel rl-enter p-4">
      <p className="rl-kicker text-[var(--rl-amber)]">
        {running ? "Waiting for result" : "Controlled verification"}
      </p>
      {hypothesis ? (
        <p className="mt-2 text-[12px] text-[var(--rl-muted)]">
          Hypothesis: {hypothesis.id} {hypothesis.title}
        </p>
      ) : null}
      <h3 className="mt-2 text-[15px] font-medium leading-6">{experiment.title}</h3>
      {hypothesis ? (
        <p className="mt-3 text-[12px] text-[var(--rl-muted)]">
          Confidence {formatPercent(hypothesis.confidence)}
        </p>
      ) : null}
      <div className="mt-2">
        <ConfidenceBar value={hypothesis?.confidence ?? experiment.confidenceBefore} />
      </div>
      <div className="mt-4">
        <p className="rl-kicker mb-1">Test</p>
        <p className="text-[13px] leading-6">{experiment.description}</p>
      </div>
      <div className="mt-3">
        <p className="rl-kicker mb-1">Expected</p>
        <p className="text-[13px] leading-6 text-[var(--rl-muted)]">{experiment.expectedResult}</p>
      </div>
      <div className="mt-3 flex flex-wrap gap-4 text-[11px] text-[var(--rl-faint)]">
        <span>Risk {experiment.risk}</span>
        {experiment.rollback ? <span>Rollback: {experiment.rollback}</span> : null}
      </div>
      <p className="mt-3 text-[11px] leading-5 text-[var(--rl-faint)]">
        RootLens does not execute production changes. You run the test and report what happened.
      </p>

      {!running ? (
        <button
          type="button"
          className="rl-btn rl-btn-primary mt-4"
          onClick={() => onStart(experiment.id)}
          disabled={busy}
        >
          Run test
        </button>
      ) : (
        <form
          className="mt-4 border-t border-[var(--rl-border)] pt-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (!result.trim()) {
              return;
            }
            onSubmit(experiment.id, result.trim());
          }}
        >
          <p className="mb-2 text-[13px] text-[var(--rl-muted)]">Waiting for observed result.</p>
          <label htmlFor="observation" className="rl-kicker mb-2 block">
            What happened when you ran the test?
          </label>
          <textarea
            id="observation"
            className="min-h-[96px] w-full resize-none bg-transparent text-[14px] leading-6 placeholder:text-[var(--rl-faint)]"
            placeholder="Latency remained 6–8 seconds and connection acquisition time stayed low."
            value={result}
            onChange={(event) => setResult(event.target.value)}
          />
          <div className="mt-3">
            <button className="rl-btn rl-btn-primary" type="submit" disabled={busy || !result.trim()}>
              Submit result
            </button>
          </div>
        </form>
      )}
    </article>
  );
}
