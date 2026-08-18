import { leadingOpenHypothesis } from "@/lib/investigation/selectors";
import type { HypothesisStatus, InvestigationState } from "@/types/investigation";

function Node({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: "muted" | "accent" | "green" | "red";
}) {
  const color =
    tone === "green"
      ? "text-[var(--rl-green)]"
      : tone === "accent"
        ? "text-[var(--rl-accent)]"
        : tone === "red"
          ? "text-[var(--rl-red)]"
          : "text-[var(--rl-text)]";
  return (
    <div className="rl-panel px-3 py-2.5">
      <p className="rl-kicker mb-1">{label}</p>
      <p className={`text-[12px] leading-5 ${color}`}>{value}</p>
    </div>
  );
}

function hypothesisTone(status: HypothesisStatus): "muted" | "accent" | "green" | "red" {
  if (status === "verified" || status === "supported") return "green";
  if (status === "rejected") return "red";
  if (status === "investigating") return "accent";
  return "muted";
}

export function InvestigationGraph({ state }: { state: InvestigationState }) {
  const lead = leadingOpenHypothesis(state.hypotheses);
  const evidence = state.evidence.find(
    (item) => item.evidenceRelationship === "supporting",
  ) ?? state.evidence.find((item) => item.evidenceRelationship !== "irrelevant");
  const experiment = [...state.experiments].reverse()[0];
  const experimentComplete = experiment?.status === "completed" || experiment?.status === "failed";

  const nodes: Array<{ label: string; value: string; tone: "muted" | "accent" | "green" | "red" }> = [
    {
      label: "Incident",
      value: state.incident.slice(0, 90),
      tone: "muted",
    },
  ];

  for (const hypothesis of state.hypotheses.slice(0, 4)) {
    nodes.push({
      label: `${hypothesis.id} · ${hypothesis.status}`,
      value: hypothesis.title,
      tone: hypothesisTone(hypothesis.status),
    });
  }

  if (evidence) {
    nodes.push({
      label: "Evidence",
      value: evidence.title.slice(0, 80),
      tone: "muted",
    });
  }

  if (experiment) {
    nodes.push({
      label: "Verification",
      value: experimentComplete
        ? `${experiment.outcome || experiment.status}: ${(experiment.actualResult || experiment.title).slice(0, 90)}`
        : experiment.status === "running"
          ? "Waiting for observed result"
          : experiment.title,
      tone: experiment.outcome === "REJECTED"
        ? "red"
        : experiment.outcome === "SUPPORTED"
          ? "green"
          : experimentComplete
            ? "muted"
            : "accent",
    });
  }

  if (state.rootCause && (state.status === "ROOT_CAUSE_VERIFIED" || state.status === "REPORT_READY")) {
    nodes.push({
      label: "Root cause",
      value: `${state.rootCause.title} · ${state.rootCause.confidence}%`,
      tone: "green",
    });
  } else if (lead && !experimentComplete) {
    nodes.push({
      label: "Current",
      value: `${lead.id} investigating`,
      tone: "accent",
    });
  }

  return (
    <section aria-labelledby="graph-heading">
      <h2 id="graph-heading" className="rl-kicker mb-3">
        Investigation graph
      </h2>
      <div className="flex flex-col items-stretch">
        {nodes.map((node, index) => (
          <div key={`${node.label}-${index}`}>
            <Node label={node.label} value={node.value} tone={node.tone} />
            {index < nodes.length - 1 ? (
              <div className="flex justify-center py-1" aria-hidden="true">
                <span className="h-4 w-px bg-[var(--rl-border-strong)]" />
              </div>
            ) : null}
          </div>
        ))}
      </div>
    </section>
  );
}
