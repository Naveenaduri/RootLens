import { EvidenceCard } from "@/components/EvidenceCard";
import { SkeletonCards } from "@/components/LoadingState";
import { computeSynthesis } from "@/lib/investigation/selectors";
import type { Evidence, EvidenceSynthesis, Hypothesis } from "@/types/investigation";

export function EvidencePanel({
  evidence,
  hypotheses = [],
  loading,
  mock,
  synthesis,
}: {
  evidence: Evidence[];
  hypotheses?: Hypothesis[];
  loading?: boolean;
  mock?: boolean;
  synthesis?: EvidenceSynthesis | null;
}) {
  const counts = synthesis && synthesis.sources === evidence.length
    ? synthesis
    : computeSynthesis(evidence, hypotheses);
  const visible = evidence.filter((item) => item.evidenceRelationship !== "irrelevant");
  const irrelevant = counts.irrelevant;

  return (
    <section aria-labelledby="evidence-heading" className="flex min-h-0 flex-col">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 id="evidence-heading" className="rl-kicker">
          Evidence
        </h2>
        <div className="flex items-center gap-2">
          {mock ? (
            <span className="text-[10px] tracking-[0.14em] uppercase text-[var(--rl-amber)]">
              Research mode: Mock
            </span>
          ) : null}
          <span className="font-mono text-[11px] text-[var(--rl-faint)]">
            {counts.sources} source{counts.sources === 1 ? "" : "s"}
          </span>
        </div>
      </div>
      {loading && evidence.length === 0 ? (
        <p className="mb-3 text-[12px] leading-5 text-[var(--rl-muted)]">
          Searching technical sources...
        </p>
      ) : null}
      {counts.sources > 0 ? (
        <div className="mb-3 border border-[var(--rl-border)] px-3 py-3">
          <p className="rl-kicker mb-2">Evidence synthesis</p>
          <p className="text-[12px] text-[var(--rl-muted)]">
            {counts.supporting} supporting · {counts.conflicting} conflicting · {counts.neutral}{" "}
            neutral
            {irrelevant > 0 ? ` · ${irrelevant} irrelevant` : ""}
          </p>
          {counts.inconclusive ? (
            <p className="mt-2 text-[13px] leading-5 text-[var(--rl-amber)]">
              External research inconclusive
            </p>
          ) : counts.strongSupportFor ? (
            <p className="mt-2 text-[13px] leading-5">
              Strong support for {counts.strongSupportFor}
            </p>
          ) : null}
          {counts.note ? (
            <p className="mt-2 text-[12px] leading-5 text-[var(--rl-faint)]">{counts.note}</p>
          ) : null}
        </div>
      ) : null}
      <div className="rl-scroll min-h-0 space-y-2 overflow-y-auto pr-1">
        {visible.length === 0 && loading ? <SkeletonCards count={2} /> : null}
        {visible.length === 0 && !loading ? (
          <p className="text-[12px] leading-5 text-[var(--rl-faint)]">
            {counts.sources > 0
              ? "No relevant external evidence found."
              : "Technical sources appear after hypothesis-specific research."}
          </p>
        ) : null}
        {visible.map((item) => (
          <EvidenceCard key={item.id} evidence={item} />
        ))}
        {irrelevant > 0 ? (
          <p className="text-[11px] text-[var(--rl-faint)]">
            {irrelevant} unrelated source{irrelevant === 1 ? "" : "s"} classified as irrelevant
          </p>
        ) : null}
      </div>
    </section>
  );
}
