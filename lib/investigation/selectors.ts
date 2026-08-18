import type {
  Evidence,
  EvidenceRelationship,
  EvidenceSourceType,
  EvidenceSynthesis,
  ExperimentOutcome,
  Hypothesis,
  HypothesisStatus,
  InvestigationState,
  InvestigationStatus,
  VerificationExperiment,
} from "@/types/investigation";

export const SOURCE_WEIGHT: Record<EvidenceSourceType, number> = {
  documentation: 0.7,
  github: 0.7,
  engineering_blog: 0.5,
  article: 0.5,
  stackoverflow: 0.3,
  other: 0.15,
};

export function evidenceWeight(item: Evidence): number {
  if (typeof item.weight === "number") {
    return item.weight;
  }
  const base = SOURCE_WEIGHT[item.sourceType] ?? 0.15;
  if ((item.relevance ?? 0) < 40 || item.evidenceRelationship === "irrelevant") {
    return 0.15;
  }
  return base;
}

export function hypothesisIdsOf(item: Evidence): string[] {
  const ids = [
    ...(item.hypothesisIds ?? []),
    item.hypothesisId ?? "",
  ].filter(Boolean);
  return [...new Set(ids)];
}

export function withHypothesisIds(item: Evidence, ids: string[]): Evidence {
  const unique = [...new Set(ids.filter(Boolean))];
  return {
    ...item,
    hypothesisIds: unique,
    hypothesisId: unique[0] || item.hypothesisId,
  };
}

export function computeSynthesis(
  evidence: Evidence[],
  hypotheses: Hypothesis[],
): EvidenceSynthesis {
  const supporting = evidence.filter((item) => item.evidenceRelationship === "supporting").length;
  const conflicting = evidence.filter((item) => item.evidenceRelationship === "conflicting").length;
  const irrelevant = evidence.filter((item) => item.evidenceRelationship === "irrelevant").length;
  const neutral = evidence.length - supporting - conflicting - irrelevant;
  const lead = leadingOpenHypothesis(hypotheses);
  const inconclusive = evidence.length === 0 || (supporting === 0 && conflicting === 0);
  return {
    sources: evidence.length,
    supporting,
    conflicting,
    neutral: Math.max(0, neutral),
    irrelevant,
    strongSupportFor: supporting > conflicting ? lead?.title : undefined,
    inconclusive,
    note: inconclusive
      ? evidence.length === 0
        ? "No relevant external evidence found."
        : "External research inconclusive. Documentation is context, not production proof."
      : supporting > conflicting
        ? "Mechanism-specific sources outweigh generic documentation. Production facts and verification still outrank docs."
        : "Evidence is mixed. A controlled verification test is more decisive than docs alone.",
  };
}

export function syncHypothesisEvidence(hypotheses: Hypothesis[], evidence: Evidence[]): Hypothesis[] {
  return hypotheses.map((hypothesis) => {
    const linked = evidence.filter((item) => hypothesisIdsOf(item).includes(hypothesis.id));
    const supportingEvidenceIds = linked
      .filter((item) => item.evidenceRelationship === "supporting")
      .map((item) => item.id);
    const conflictingEvidenceIds = linked
      .filter((item) => item.evidenceRelationship === "conflicting")
      .map((item) => item.id);
    const neutralEvidenceIds = linked
      .filter(
        (item) =>
          item.evidenceRelationship === "neutral" ||
          !item.evidenceRelationship ||
          item.evidenceRelationship === "irrelevant",
      )
      .map((item) => item.id);
    return {
      ...hypothesis,
      supportingEvidenceIds,
      conflictingEvidenceIds,
      neutralEvidenceIds,
    };
  });
}

export function deriveHypothesisStatus(
  hypothesis: Hypothesis,
  experiments: VerificationExperiment[],
): HypothesisStatus {
  const related = experiments.filter((item) => item.hypothesisId === hypothesis.id);
  const latest = [...related].reverse()[0];
  if (hypothesis.status === "verified") {
    return "verified";
  }
  if (latest?.outcome === "REJECTED" || hypothesis.status === "rejected") {
    return "rejected";
  }
  if (latest?.outcome === "SUPPORTED") {
    return "supported";
  }
  if (latest?.status === "proposed" || latest?.status === "running") {
    return "investigating";
  }
  if (hypothesis.conflictingEvidenceIds.length > hypothesis.supportingEvidenceIds.length) {
    return "conflicted";
  }
  if (hypothesis.supportingEvidenceIds.length > 0) {
    return "supported";
  }
  if (hypothesis.status === "investigating") {
    return "investigating";
  }
  return hypothesis.status === "possible" ? "possible" : "possible";
}

export function applyHypothesisStatuses(
  hypotheses: Hypothesis[],
  experiments: VerificationExperiment[],
): Hypothesis[] {
  const lead = leadingOpenHypothesis(
    hypotheses.map((item) => ({
      ...item,
      status: item.status === "verified" || item.status === "rejected" ? item.status : "possible",
    })),
  );
  return hypotheses.map((hypothesis) => {
    const status = deriveHypothesisStatus(hypothesis, experiments);
    if (status === "verified" || status === "rejected") {
      return { ...hypothesis, status };
    }
    if (lead && hypothesis.id === lead.id && status !== "supported" && status !== "conflicted") {
      return { ...hypothesis, status: "investigating" };
    }
    return { ...hypothesis, status };
  });
}

export function capConfidenceFromExternalEvidence(
  hypothesis: Hypothesis,
  evidence: Evidence[],
): number {
  const supporting = evidence.filter(
    (item) =>
      hypothesisIdsOf(item).includes(hypothesis.id) && item.evidenceRelationship === "supporting",
  );
  if (supporting.length === 0) {
    return Math.min(hypothesis.confidence, (hypothesis.initialConfidence || hypothesis.confidence) + 8);
  }
  const maxWeight = Math.max(...supporting.map(evidenceWeight), 0.15);
  if (maxWeight <= 0.7) {
    return Math.min(hypothesis.confidence, 58);
  }
  return hypothesis.confidence;
}

export function applyEvidenceAssessmentsToEvidence(
  evidence: Evidence[],
  assessments: Array<{
    id: string;
    hypothesisId?: string;
    evidenceRelationship: EvidenceRelationship;
    relationshipReason: string;
    relevance: number;
    relevant: boolean;
  }>,
): Evidence[] {
  const byId = new Map(assessments.map((item) => [item.id, item]));
  return evidence.map((item) => {
    const assessment = byId.get(item.id);
    if (!assessment) {
      return {
        ...withHypothesisIds(item, hypothesisIdsOf(item)),
        weight: evidenceWeight(item),
      };
    }
    const relationship: EvidenceRelationship =
      assessment.relevant === false || assessment.relevance < 25
        ? "irrelevant"
        : assessment.evidenceRelationship;
    const next = withHypothesisIds(
      {
        ...item,
        evidenceRelationship: relationship,
        relationshipReason: assessment.relationshipReason,
        relevance: assessment.relevance || item.relevance,
        suppressed: relationship === "irrelevant",
      },
      assessment.hypothesisId ? [assessment.hypothesisId] : hypothesisIdsOf(item),
    );
    return { ...next, weight: evidenceWeight(next) };
  });
}

export function leadingOpenHypothesis(hypotheses: Hypothesis[]): Hypothesis | null {
  const open = hypotheses.filter(
    (item) => item.status !== "rejected" && item.status !== "verified",
  );
  const pool = open.length > 0 ? open : hypotheses;
  if (pool.length === 0) {
    return null;
  }
  return [...pool].sort((a, b) => b.confidence - a.confidence)[0] ?? null;
}

export function completedTests(state: Pick<InvestigationState, "experiments">): VerificationExperiment[] {
  return state.experiments.filter(
    (item) => item.status === "completed" || item.status === "failed",
  );
}

export function hasSupportedVerification(state: Pick<InvestigationState, "experiments">): boolean {
  return state.experiments.some(
    (item) => item.status === "completed" && item.outcome === "SUPPORTED",
  );
}

export function derivedMetrics(state: InvestigationState): InvestigationState["metrics"] {
  return {
    questionsAsked: state.metrics.questionsAsked,
    hypothesesTested: state.hypotheses.length,
    evidenceReviewed: state.evidence.length,
    verificationTests: completedTests(state).length,
    duration: state.metrics.duration,
  };
}

export function headerStatusLabel(status: InvestigationStatus): string {
  switch (status) {
    case "RESEARCHING":
      return "Researching";
    case "VERIFICATION_PROPOSED":
    case "AWAITING_VERIFICATION":
      return "Awaiting verification";
    case "VERIFICATION_IN_PROGRESS":
      return "Testing";
    case "VERIFICATION_COMPLETED":
      return "Analyzing result";
    case "ROOT_CAUSE_VERIFIED":
      return "Root cause verified";
    case "REPORT_READY":
      return "Report ready";
    case "FAILED":
      return "Paused";
    default:
      return "Investigating";
  }
}

export function isReportReady(state: InvestigationState): boolean {
  return (
    Boolean(state.rootCause) &&
    (state.status === "REPORT_READY" || state.status === "ROOT_CAUSE_VERIFIED")
  );
}

export function loadingLabel(state: InvestigationState): string {
  switch (state.status) {
    case "RESEARCHING":
      return "Searching technical sources...";
    case "ANALYZING_EVIDENCE":
      return "Analyzing evidence...";
    case "GENERATING_HYPOTHESES":
      return "Generating competing hypotheses...";
    case "VERIFICATION_IN_PROGRESS":
      return "Waiting for observed result.";
    case "VERIFICATION_COMPLETED":
      return "Analyzing result...";
    case "FAILED":
      return state.error || "Investigation reasoning temporarily unavailable.";
    default:
      return state.currentStep || "Investigating";
  }
}

export function productionFactCount(state: InvestigationState): number {
  return state.messages.filter((item) => item.role === "user").length;
}

export function canVerifyRootCause(state: InvestigationState): boolean {
  const lead = leadingOpenHypothesis(state.hypotheses) ??
    state.hypotheses.find((item) => item.status === "supported");
  if (!lead) {
    return false;
  }
  const confirmed = hasSupportedVerification(state);
  if (confirmed && productionFactCount(state) >= 1 && lead.confidence >= 70) {
    return true;
  }
  const strongProduction =
    productionFactCount(state) >= 3 &&
    lead.supportingEvidenceIds.length >= 3 &&
    lead.conflictingEvidenceIds.length === 0 &&
    lead.confidence >= 90 &&
    (state.analysisRoundCount ?? 0) >= 1;
  return strongProduction;
}

export function activeExperiment(
  state: InvestigationState,
): VerificationExperiment | undefined {
  return [...state.experiments]
    .reverse()
    .find((item) => item.status === "proposed" || item.status === "running");
}

export function latestCompletedExperiment(
  state: InvestigationState,
): VerificationExperiment | undefined {
  return [...state.experiments]
    .reverse()
    .find((item) => item.status === "completed" || item.status === "failed");
}

export function outcomeFromLegacy(value: string): ExperimentOutcome {
  if (value === "confirmed" || value === "supported" || value === "SUPPORTED") {
    return "SUPPORTED";
  }
  if (value === "contradicted" || value === "failed" || value === "REJECTED") {
    return "REJECTED";
  }
  return "INCONCLUSIVE";
}
