"use client";

import { useEffect, useState } from "react";
import { EvidencePanel } from "@/components/EvidencePanel";
import { HypothesisPanel } from "@/components/HypothesisPanel";
import { InvestigationChat } from "@/components/InvestigationChat";
import { InvestigationGraph } from "@/components/InvestigationGraph";
import { InvestigationHeader } from "@/components/InvestigationHeader";
import { InvestigationTimeline } from "@/components/InvestigationTimeline";
import { RootCauseReport } from "@/components/RootCauseReport";
import { VerificationCard } from "@/components/VerificationCard";
import { isReportReady } from "@/lib/investigation/selectors";
import type { InvestigationState, ProviderStatus } from "@/types/investigation";

export function InvestigationDashboard({
  state,
  providers,
  busy,
  onSubmit,
  onRetry,
  onReset,
  onStartTest,
  onVerify,
  onInvestigateNext,
}: {
  state: InvestigationState;
  providers: ProviderStatus;
  busy: boolean;
  onSubmit: (message: string) => void;
  onRetry: () => void;
  onReset: () => void;
  onStartTest: (experimentId: string) => void;
  onVerify: (experimentId: string, actualResult: string) => void;
  onInvestigateNext: () => void;
}) {
  const [now, setNow] = useState(Date.now());
  const completed = isReportReady(state);
  const loadingSide = busy && (state.hypotheses.length === 0 || state.evidence.length === 0);

  useEffect(() => {
    if (completed) {
      return;
    }
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [completed]);

  const elapsed = completed
    ? state.metrics.duration
    : now - new Date(state.startedAt).getTime();

  return (
    <div className="flex min-h-dvh flex-col">
      <InvestigationHeader state={state} providers={providers} elapsedMs={elapsed} />
      <div
        className={`grid min-h-0 flex-1 gap-4 p-4 md:p-5 ${
          completed
            ? "lg:grid-cols-[minmax(280px,0.9fr)_minmax(0,1.4fr)]"
            : "lg:grid-cols-[minmax(280px,1.05fr)_minmax(230px,0.8fr)_minmax(300px,1.05fr)]"
        } md:grid-cols-2`}
      >
        <div className="rl-panel flex min-h-[420px] flex-col p-4 md:min-h-0">
          <InvestigationChat
            state={state}
            busy={busy}
            onSubmit={onSubmit}
            onRetry={onRetry}
          />
        </div>

        {completed && state.rootCause ? (
          <div className="rl-panel min-h-[420px] p-5 md:col-span-1 lg:col-span-1">
            <RootCauseReport state={state} onReset={onReset} />
          </div>
        ) : (
          <>
            <div className="flex min-h-0 flex-col gap-4 md:col-span-2 lg:col-span-1">
              <div className="rl-panel min-h-[220px] p-4">
                <InvestigationTimeline events={state.timeline} />
              </div>
              <div className="rl-panel p-4">
                <InvestigationGraph state={state} />
              </div>
            </div>
            <div className="flex min-h-0 flex-col gap-4 md:col-span-2 lg:col-span-1">
              {state.experiments.length > 0 ? (
                <VerificationCard
                  state={state}
                  busy={busy}
                  onStart={onStartTest}
                  onSubmit={onVerify}
                  onInvestigateNext={onInvestigateNext}
                />
              ) : null}
              <div className="rl-panel min-h-[240px] flex-1 p-4">
                <HypothesisPanel
                  hypotheses={state.hypotheses}
                  evidence={state.evidence}
                  loading={loadingSide}
                />
              </div>
              <div className="rl-panel min-h-[240px] flex-1 p-4">
                <EvidencePanel
                  evidence={state.evidence}
                  hypotheses={state.hypotheses}
                  loading={busy && state.status === "RESEARCHING"}
                  mock={state.researchMode === "mock"}
                  synthesis={state.evidenceSynthesis}
                />
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
