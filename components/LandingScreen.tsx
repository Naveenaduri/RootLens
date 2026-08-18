"use client";

import { FormEvent, useState } from "react";
import { providerLabels } from "@/components/InvestigationHeader";
import type { ProviderStatus } from "@/types/investigation";

export const EXAMPLE_INCIDENTS = [
  {
    label: "API returning 401s",
    text: "Our checkout API started returning 401 errors after yesterday's deployment.",
  },
  {
    label: "Payment API latency",
    text: "Our payment API latency jumped from around 200ms to 5–6 seconds shortly after this morning's deployment. We're also seeing a spike in request timeouts, but the API isn't returning more 5xx errors than usual.",
  },
  {
    label: "Database latency increased",
    text: "Our database latency increased from 100ms to 4 seconds after deployment.",
  },
  {
    label: "Deployment caused errors",
    text: "We started seeing elevated 500 errors immediately after today's production deploy.",
  },
  {
    label: "Users can't log in",
    text: "Our users are being logged out unexpectedly after the latest release.",
  },
  {
    label: "Regional timeouts",
    text: "Users in Europe are getting intermittent timeout errors.",
  },
];

export function LandingScreen({
  providers,
  geminiReady,
  onStart,
  error,
}: {
  providers: ProviderStatus;
  geminiReady: boolean;
  onStart: (incident: string) => void;
  error?: string | null;
}) {
  const [incident, setIncident] = useState("");
  const labels = providerLabels(providers);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!incident.trim()) {
      return;
    }
    onStart(incident.trim());
  }

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col px-5 py-6 md:px-8">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[13px] font-medium tracking-[0.2em]">ROOTLENS</p>
          <p className="rl-kicker mt-1">AI incident investigation</p>
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[var(--rl-muted)]">
          <span>
            Gemini <span className={providers.gemini === "connected" ? "text-[var(--rl-green)]" : "text-[var(--rl-red)]"}>{labels.gemini}</span>
          </span>
          <span>
            Exa <span className={providers.exa === "connected" ? "text-[var(--rl-green)]" : "text-[var(--rl-amber)]"}>{labels.exa}</span>
          </span>
        </div>
      </header>

      <main className="flex flex-1 flex-col justify-center py-16">
        <h1 className="max-w-xl text-[40px] leading-[1.1] tracking-[-0.05em] md:text-[48px]">
          Turn vague incidents into verified root causes.
        </h1>
        <p className="mt-5 max-w-xl text-[15px] leading-7 text-[var(--rl-muted)]">
          Describe what went wrong. RootLens asks the right questions, investigates evidence, tests
          hypotheses, and explains what actually happened.
        </p>

        <form className="rl-panel mt-10 p-4 md:p-5" onSubmit={handleSubmit}>
          <label htmlFor="incident" className="rl-kicker mb-3 block">
            What’s going wrong?
          </label>
          <textarea
            id="incident"
            className="min-h-[120px] w-full resize-none bg-transparent text-[15px] leading-7 text-[var(--rl-text)] placeholder:text-[var(--rl-faint)]"
            placeholder="Our checkout API started returning 401 errors after yesterday's deployment..."
            value={incident}
            onChange={(event) => setIncident(event.target.value)}
          />
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button
              className="rl-btn rl-btn-primary"
              type="submit"
              disabled={!incident.trim() || !geminiReady}
            >
              Start investigation
            </button>
          </div>
          {!geminiReady ? (
            <p className="mt-3 text-[12px] text-[var(--rl-amber)]">
              Add GEMINI_API_KEY to .env.local and restart the server to begin an investigation.
            </p>
          ) : null}
          {error ? <p className="mt-3 text-[12px] text-[var(--rl-red)]">{error}</p> : null}
        </form>

        <div className="mt-6 flex flex-wrap gap-2">
          {EXAMPLE_INCIDENTS.map((example) => (
            <button
              key={example.label}
              type="button"
              className="rl-chip"
              onClick={() => setIncident(example.text)}
            >
              {example.label}
            </button>
          ))}
        </div>
      </main>
    </div>
  );
}
