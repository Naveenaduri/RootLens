import { hostnameFromUrl } from "@/lib/format";
import type { Evidence, EvidenceSourceType } from "@/types/investigation";

const SOURCE_LABEL: Record<EvidenceSourceType, string> = {
  documentation: "Docs",
  github: "GitHub",
  stackoverflow: "Stack Overflow",
  engineering_blog: "Engineering blog",
  article: "Article",
  other: "Source",
};

export function EvidenceCard({ evidence }: { evidence: Evidence }) {
  const relationship =
    evidence.evidenceRelationship === "supporting"
      ? { label: "Supports hypothesis", className: "text-[var(--rl-green)]" }
      : evidence.evidenceRelationship === "conflicting"
        ? { label: "Conflicts with hypothesis", className: "text-[var(--rl-red)]" }
        : evidence.evidenceRelationship === "irrelevant"
          ? { label: "Irrelevant", className: "text-[var(--rl-faint)]" }
          : { label: "Neutral", className: "text-[var(--rl-faint)]" };

  return (
    <article className="rl-panel rl-enter p-3.5">
      <div className="mb-2 flex items-center justify-between gap-3">
        <p className="rl-kicker">{SOURCE_LABEL[evidence.sourceType]} · {evidence.source}</p>
        <span className="font-mono text-[11px] text-[var(--rl-muted)]">{evidence.relevance}%</span>
      </div>
      <h3 className="mb-2 text-[13px] font-medium leading-5">{evidence.title}</h3>
      <p className="mb-3 text-[12px] leading-5 text-[var(--rl-muted)]">{evidence.excerpt}</p>
      <p className={`text-[11px] tracking-[0.08em] uppercase ${relationship.className}`}>
        {relationship.label}
      </p>
      {evidence.relationshipReason ? (
        <p className="mt-2 text-[12px] leading-5 text-[var(--rl-muted)]">
          Why it matters: {evidence.relationshipReason}
        </p>
      ) : null}
      <div className="mt-3 flex items-center justify-between gap-2">
        <span className="text-[11px] text-[var(--rl-faint)]">{hostnameFromUrl(evidence.url)}</span>
        <a
          className="text-[12px] text-[var(--rl-accent)] hover:underline"
          href={evidence.url}
          target="_blank"
          rel="noopener noreferrer"
        >
          View source
        </a>
      </div>
    </article>
  );
}
