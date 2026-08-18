import { headerStatusLabel } from "@/lib/investigation/selectors";
import type { InvestigationStatus } from "@/types/investigation";

const TONES: Record<InvestigationStatus, string> = {
  RECEIVED: "text-[var(--rl-accent)]",
  GATHERING_CONTEXT: "text-[var(--rl-amber)]",
  CONTEXT_COMPLETE: "text-[var(--rl-accent)]",
  GENERATING_HYPOTHESES: "text-[var(--rl-accent)]",
  RESEARCHING: "text-[var(--rl-accent)]",
  ANALYZING_EVIDENCE: "text-[var(--rl-accent)]",
  VERIFICATION_PROPOSED: "text-[var(--rl-amber)]",
  AWAITING_VERIFICATION: "text-[var(--rl-amber)]",
  VERIFICATION_IN_PROGRESS: "text-[var(--rl-amber)]",
  VERIFICATION_COMPLETED: "text-[var(--rl-accent)]",
  ROOT_CAUSE_VERIFIED: "text-[var(--rl-green)]",
  REPORT_READY: "text-[var(--rl-green)]",
  FAILED: "text-[var(--rl-red)]",
};

export function StatusBadge({ status }: { status: InvestigationStatus }) {
  const complete = status === "ROOT_CAUSE_VERIFIED" || status === "REPORT_READY";
  return (
    <span className={`inline-flex items-center gap-2 text-[11px] font-medium tracking-[0.14em] uppercase ${TONES[status]}`}>
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          complete
            ? "bg-[var(--rl-green)]"
            : status === "FAILED"
              ? "bg-[var(--rl-red)]"
              : "bg-current shadow-[0_0_0_4px_var(--rl-accent-dim)]"
        }`}
      />
      {headerStatusLabel(status)}
    </span>
  );
}
