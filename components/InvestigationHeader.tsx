import { StatusBadge } from "@/components/StatusBadge";
import { formatDuration } from "@/lib/format";
import { derivedMetrics } from "@/lib/investigation/selectors";
import type { InvestigationState, ProviderStatus } from "@/types/investigation";

function Pill({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  const tone =
    value === "Connected"
      ? "text-[var(--rl-green)]"
      : value === "Mock mode"
        ? "text-[var(--rl-amber)]"
        : "text-[var(--rl-faint)]";
  return (
    <span className="inline-flex items-center gap-2 text-[11px] text-[var(--rl-muted)]">
      {label}
      <span className={tone}>{value}</span>
    </span>
  );
}

export function providerLabels(status: ProviderStatus): Record<keyof ProviderStatus, string> {
  return {
    gemini: status.gemini === "connected" ? "Connected" : "Not configured",
    exa:
      status.exa === "connected" ? "Connected" : status.exa === "mock" ? "Mock mode" : "Unavailable",
  };
}

export function InvestigationHeader({
  state,
  providers,
  elapsedMs,
}: {
  state: InvestigationState;
  providers: ProviderStatus;
  elapsedMs: number;
}) {
  const labels = providerLabels(providers);
  const metrics = derivedMetrics(state);
  return (
    <header className="flex flex-col gap-4 border-b border-[var(--rl-border)] px-4 py-4 md:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-[13px] font-medium tracking-[0.18em]">ROOTLENS</span>
          <span className="font-mono text-[12px] text-[var(--rl-muted)]">{state.id}</span>
          <StatusBadge status={state.status} />
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          <Pill label="Gemini" value={labels.gemini} />
          <Pill label="Exa" value={labels.exa} />
        </div>
      </div>
      <div className="grid gap-4 md:grid-cols-[minmax(0,1.4fr)_auto]">
        <div>
          <p className="rl-kicker mb-1">Incident</p>
          <p className="text-[14px] leading-6 text-[var(--rl-text)]">{state.incident}</p>
        </div>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-5">
          <div>
            <dt className="rl-kicker">Questions</dt>
            <dd className="font-mono text-[13px]">{metrics.questionsAsked}</dd>
          </div>
          <div>
            <dt className="rl-kicker">Hypotheses</dt>
            <dd className="font-mono text-[13px]">{metrics.hypothesesTested}</dd>
          </div>
          <div>
            <dt className="rl-kicker">Sources</dt>
            <dd className="font-mono text-[13px]">{metrics.evidenceReviewed}</dd>
          </div>
          <div>
            <dt className="rl-kicker">Tests</dt>
            <dd className="font-mono text-[13px]">{metrics.verificationTests}</dd>
          </div>
          <div>
            <dt className="rl-kicker">Duration</dt>
            <dd className="font-mono text-[13px]">{formatDuration(elapsedMs)}</dd>
          </div>
        </dl>
      </div>
    </header>
  );
}
