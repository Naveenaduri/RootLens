import { HypothesisCard } from "@/components/HypothesisCard";
import { SkeletonCards } from "@/components/LoadingState";
import type { Evidence, Hypothesis } from "@/types/investigation";

export function HypothesisPanel({
  hypotheses,
  evidence = [],
  loading,
}: {
  hypotheses: Hypothesis[];
  evidence?: Evidence[];
  loading?: boolean;
}) {
  return (
    <section aria-labelledby="hypotheses-heading" className="flex min-h-0 flex-col">
      <div className="mb-3 flex items-center justify-between">
        <h2 id="hypotheses-heading" className="rl-kicker">
          Hypotheses
        </h2>
        <span className="font-mono text-[11px] text-[var(--rl-faint)]">{hypotheses.length}</span>
      </div>
      {hypotheses.length > 0 ? (
        <p className="mb-3 text-[12px] leading-5 text-[var(--rl-faint)]">
          We don’t know yet. These are competing explanations.
        </p>
      ) : null}
      <div className="rl-scroll min-h-0 space-y-2 overflow-y-auto pr-1">
        {hypotheses.length === 0 && loading ? <SkeletonCards count={3} /> : null}
        {hypotheses.length === 0 && !loading ? (
          <p className="text-[12px] leading-5 text-[var(--rl-faint)]">
            Hypotheses appear after enough context is gathered.
          </p>
        ) : null}
        {hypotheses
          .slice()
          .sort((a, b) => {
            if (a.status === "verified" && b.status !== "verified") return -1;
            if (b.status === "verified" && a.status !== "verified") return 1;
            if (a.status === "rejected" && b.status !== "rejected") return 1;
            if (b.status === "rejected" && a.status !== "rejected") return -1;
            return b.confidence - a.confidence;
          })
          .map((hypothesis) => (
          <HypothesisCard key={hypothesis.id} hypothesis={hypothesis} evidence={evidence} />
        ))}
      </div>
    </section>
  );
}
