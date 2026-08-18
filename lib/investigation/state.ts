import { createId, createInvestigationId } from "@/lib/ids";
import {
  applyHypothesisStatuses,
  canVerifyRootCause,
  computeSynthesis,
  derivedMetrics,
  hasSupportedVerification,
  leadingOpenHypothesis,
  syncHypothesisEvidence,
} from "@/lib/investigation/selectors";
import type {
  ConfidencePoint,
  Evidence,
  Hypothesis,
  InvestigationState,
  InvestigationStatus,
  Message,
  TimelineEvent,
  TimelineEventStatus,
} from "@/types/investigation";

const now = () => new Date().toISOString();

export const TIMELINE_IDS = {
  incident: "incident",
  context: "context",
  hypotheses: "hypotheses",
  queries: "queries",
  evidence: "evidence",
  analyzing: "analyzing",
  verificationProposed: "verificationProposed",
  verificationStarted: "verificationStarted",
  verificationResult: "verificationResult",
  hypothesisUpdated: "hypothesisUpdated",
  verifying: "verifying",
  report: "report",
} as const;

function event(
  id: string,
  label: string,
  status: TimelineEventStatus,
  detail?: string,
): TimelineEvent {
  return { id, label, detail, status, at: now() };
}

export function createInvestigation(incident: string): InvestigationState {
  return reconcileInvestigation({
    id: createInvestigationId(),
    incident: incident.trim(),
    status: "RECEIVED",
    currentStep: "Incident received",
    messages: [
      {
        id: createId("msg"),
        role: "investigator",
        content: "Incident received. I’m gathering context before testing hypotheses.",
        kind: "system",
        createdAt: now(),
      },
    ],
    hypotheses: [],
    evidence: [],
    researchQueries: [],
    researchPlan: [],
    experiments: [],
    evidenceSynthesis: null,
    timeline: [event(TIMELINE_IDS.incident, "Incident received", "complete")],
    rootCause: null,
    startedAt: now(),
    completedAt: null,
    metrics: {
      questionsAsked: 0,
      hypothesesTested: 0,
      evidenceReviewed: 0,
      verificationTests: 0,
      duration: 0,
    },
    error: null,
    researchMode: null,
    researchRoundCount: 0,
    analysisRoundCount: 0,
    awaitingUser: false,
  });
}

export function addMessage(
  state: InvestigationState,
  message: Omit<Message, "id" | "createdAt">,
): InvestigationState {
  const last = state.messages[state.messages.length - 1];
  const content = message.content.trim();
  if (
    last &&
    last.role === message.role &&
    last.content.trim() === content
  ) {
    return state;
  }
  return reconcileInvestigation({
    ...state,
    messages: [
      ...state.messages,
      {
        ...message,
        content,
        id: createId("msg"),
        createdAt: now(),
      },
    ],
  });
}

export function recordTimeline(
  state: InvestigationState,
  id: string,
  label: string,
  status: TimelineEventStatus,
  detail?: string,
): InvestigationState {
  const existing = state.timeline.find((item) => item.id === id);
  if (!existing) {
    return reconcileInvestigation({
      ...state,
      timeline: [...state.timeline, event(id, label, status, detail)],
    });
  }
  return reconcileInvestigation({
    ...state,
    timeline: state.timeline.map((item) =>
      item.id === id
        ? {
            ...item,
            label,
            status,
            detail: detail ?? item.detail,
            at: status === "pending" ? item.at : now(),
          }
        : item,
    ),
  });
}

export function setTimelineStatus(
  state: InvestigationState,
  id: string,
  status: TimelineEventStatus,
  detail?: string,
): InvestigationState {
  const labels: Record<string, string> = {
    [TIMELINE_IDS.incident]: "Incident received",
    [TIMELINE_IDS.context]: "Context gathered",
    [TIMELINE_IDS.hypotheses]: "Hypotheses generated",
    [TIMELINE_IDS.queries]: "Research queries generated",
    [TIMELINE_IDS.evidence]: "Technical evidence gathered",
    [TIMELINE_IDS.analyzing]: "Evidence analyzed",
    [TIMELINE_IDS.verificationProposed]: "Verification proposed",
    [TIMELINE_IDS.verificationStarted]: "Verification started",
    [TIMELINE_IDS.verificationResult]: "Verification result received",
    [TIMELINE_IDS.hypothesisUpdated]: "Hypothesis updated",
    [TIMELINE_IDS.verifying]: "Root cause verified",
    [TIMELINE_IDS.report]: "Final report",
  };
  return recordTimeline(state, id, labels[id] || id, status, detail);
}

export function mergeEvidence(existing: Evidence[], incoming: Evidence[]): Evidence[] {
  const seen = new Set(existing.map((item) => item.url));
  const merged = [...existing];
  for (const item of incoming) {
    if (seen.has(item.url)) {
      continue;
    }
    seen.add(item.url);
    merged.push({
      ...item,
      hypothesisIds: item.hypothesisIds?.length
        ? item.hypothesisIds
        : item.hypothesisId
          ? [item.hypothesisId]
          : [],
    });
  }
  return merged;
}

export function withDuration(state: InvestigationState): InvestigationState {
  return reconcileInvestigation({
    ...state,
    metrics: {
      ...state.metrics,
      duration: Date.now() - new Date(state.startedAt).getTime(),
    },
  });
}

export function setStatus(
  state: InvestigationState,
  status: InvestigationStatus,
  currentStep: string,
  awaitingUser = false,
): InvestigationState {
  return reconcileInvestigation({
    ...state,
    status,
    currentStep,
    awaitingUser,
    error: status === "FAILED" ? state.error : null,
  });
}

export function failInvestigation(state: InvestigationState, error: string): InvestigationState {
  return withDuration({
    ...state,
    status: "FAILED",
    currentStep: "Investigation paused",
    awaitingUser: false,
    error,
  });
}

export function confidenceLabel(
  stage: ConfidencePoint["stage"],
  supportingCount: number,
  outcome?: "SUPPORTED" | "REJECTED" | "INCONCLUSIVE",
): string {
  if (stage === "initial") {
    return "Initial hypothesis";
  }
  if (stage === "evidence") {
    return supportingCount > 0 ? "Evidence-supported" : "Evidence reviewed";
  }
  if (outcome === "REJECTED") {
    return "Rejected by verification";
  }
  if (outcome === "INCONCLUSIVE") {
    return "Inconclusive verification";
  }
  return "Experiment verified";
}

export function appendConfidence(
  hypothesis: Hypothesis,
  value: number,
  stage: ConfidencePoint["stage"],
  outcome?: "SUPPORTED" | "REJECTED" | "INCONCLUSIVE",
): Hypothesis {
  const label = confidenceLabel(stage, hypothesis.supportingEvidenceIds.length, outcome);
  const history = hypothesis.confidenceHistory ?? [];
  const last = history[history.length - 1];
  if (last && last.stage === stage && last.value === value && last.label === label) {
    return { ...hypothesis, confidence: value, confidenceHistory: history };
  }
  return {
    ...hypothesis,
    previousConfidence: hypothesis.confidence,
    confidence: value,
    confidenceHistory: [...history, { value, stage, label, at: now() }],
  };
}

export function leadingHypothesis(hypotheses: Hypothesis[]): Hypothesis | null {
  return leadingOpenHypothesis(hypotheses);
}

export function reconcileInvestigation(state: InvestigationState): InvestigationState {
  const hypotheses = applyHypothesisStatuses(
    syncHypothesisEvidence(state.hypotheses, state.evidence),
    state.experiments,
  );
  const evidenceSynthesis = computeSynthesis(state.evidence, hypotheses);
  const next: InvestigationState = {
    ...state,
    hypotheses,
    evidenceSynthesis,
    metrics: derivedMetrics({
      ...state,
      hypotheses,
    }),
  };
  if (next.rootCause && next.status === "ROOT_CAUSE_VERIFIED") {
    return { ...next, status: "REPORT_READY" };
  }
  return next;
}

export { canVerifyRootCause, hasSupportedVerification };
