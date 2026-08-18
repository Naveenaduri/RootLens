"use client";

import { useMemo, useRef, useState } from "react";
import { InvestigationDashboard } from "@/components/InvestigationDashboard";
import { LandingScreen } from "@/components/LandingScreen";
import {
  continueInvestigation,
  startInvestigation,
  startVerificationRun,
  submitExperimentResult,
  submitUserMessage,
} from "@/lib/investigation/engine";
import {
  requestAnalyze,
  requestInvestigate,
  requestResearch,
  requestVerify,
} from "@/lib/investigation/api";
import type { AppProviders, InvestigationState, ProviderStatus } from "@/types/investigation";

export function RootLensApp({ providers }: { providers: AppProviders }) {
  const [state, setState] = useState<InvestigationState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const stateRef = useRef<InvestigationState | null>(null);
  stateRef.current = state;

  const providerStatus: ProviderStatus = {
    gemini: providers.geminiConfigured ? "connected" : "missing",
    exa: providers.exaConfigured ? "connected" : "mock",
  };

  const services = useMemo(
    () => ({
      investigate: requestInvestigate,
      research: requestResearch,
      analyze: requestAnalyze,
      analyzeExperiment: requestVerify,
    }),
    [],
  );

  async function run(task: () => Promise<InvestigationState>) {
    setBusy(true);
    setError(null);
    try {
      const next = await task();
      setState(next);
    } catch (caught) {
      const message =
        caught instanceof Error ? caught.message : "The investigation hit a problem.";
      setError(message);
    } finally {
      setBusy(false);
    }
  }

  function start(incident: string) {
    void run(() => startInvestigation(incident, services, setState));
  }

  function submit(message: string) {
    const current = stateRef.current;
    if (!current) {
      return;
    }
    void run(() => submitUserMessage(current, message, services, setState));
  }

  function startTest(experimentId: string) {
    const current = stateRef.current;
    if (!current) {
      return;
    }
    setState(startVerificationRun(current, experimentId));
  }

  function submitVerification(experimentId: string, actualResult: string) {
    const current = stateRef.current;
    if (!current) {
      return;
    }
    void run(() =>
      submitExperimentResult(current, experimentId, actualResult, services, setState),
    );
  }

  function retry() {
    const current = stateRef.current;
    if (!current) {
      return;
    }
    void run(() =>
      continueInvestigation(
        { ...current, status: "GATHERING_CONTEXT", error: null, awaitingUser: false },
        services,
        setState,
      ),
    );
  }

  function investigateNext() {
    const current = stateRef.current;
    if (!current) {
      return;
    }
    void run(() =>
      continueInvestigation(
        { ...current, error: null, awaitingUser: false },
        services,
        setState,
      ),
    );
  }

  function reset() {
    setState(null);
    setError(null);
  }

  return (
    <div className="rl-app">
      {state ? (
        <InvestigationDashboard
          state={state}
          providers={providerStatus}
          busy={busy}
          onSubmit={submit}
          onRetry={retry}
          onReset={reset}
          onStartTest={startTest}
          onVerify={submitVerification}
          onInvestigateNext={investigateNext}
        />
      ) : (
        <LandingScreen
          providers={providerStatus}
          geminiReady={providers.geminiConfigured}
          onStart={start}
          error={error}
        />
      )}
    </div>
  );
}
