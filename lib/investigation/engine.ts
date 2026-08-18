import { computeGuidance } from "@/lib/gemini/prompts";
import { toUserMessage } from "@/lib/errors";
import { createId } from "@/lib/ids";
import {
  activeExperiment,
  capConfidenceFromExternalEvidence,
  hasSupportedVerification,
  leadingOpenHypothesis,
} from "@/lib/investigation/selectors";
import {
  addMessage,
  appendConfidence,
  canVerifyRootCause,
  createInvestigation,
  failInvestigation,
  leadingHypothesis,
  mergeEvidence,
  recordTimeline,
  reconcileInvestigation,
  setStatus,
  setTimelineStatus,
  TIMELINE_IDS,
  withDuration,
} from "@/lib/investigation/state";
import type {
  AnalyzeRequestBody,
  AnalyzeResult,
  Evidence,
  ExperimentAnalysisResult,
  GeminiAction,
  Hypothesis,
  InvestigateRequestBody,
  InvestigationState,
  ProposeVerificationAction,
  ResearchQuery,
  ResearchRequestBody,
  ResearchResponseBody,
  VerifyRequestBody,
} from "@/types/investigation";

const MAX_ENGINE_STEPS = 10;
const MAX_RESEARCH_ROUNDS = 2;

export interface InvestigationServices {
  investigate(payload: InvestigateRequestBody): Promise<GeminiAction>;
  research(payload: ResearchRequestBody): Promise<ResearchResponseBody>;
  analyze(payload: AnalyzeRequestBody): Promise<AnalyzeResult>;
  analyzeExperiment(payload: VerifyRequestBody): Promise<ExperimentAnalysisResult>;
}

function guidanceFrom(state: InvestigationState) {
  const lead = leadingHypothesis(state.hypotheses);
  const last = [...state.experiments].reverse().find((item) => item.outcome);
  return computeGuidance({
    questionsAsked: state.metrics.questionsAsked,
    hypothesisCount: state.hypotheses.length,
    evidenceCount: state.evidence.length,
    researchRoundCount: state.researchRoundCount ?? 0,
    analysisRoundCount: state.analysisRoundCount ?? 0,
    experimentCount: state.experiments.length,
    experimentConfirmed: hasSupportedVerification(state),
    lastOutcome: last?.outcome ?? null,
    leadingConfidence: lead?.confidence ?? 0,
  });
}

function toInvestigatePayload(state: InvestigationState): InvestigateRequestBody {
  return {
    incident: state.incident,
    messages: state.messages,
    hypotheses: state.hypotheses,
    evidence: state.evidence,
    experiments: state.experiments,
    currentState: {
      id: state.id,
      status: state.status,
      currentStep: state.currentStep,
      researchQueries: state.researchQueries,
      metrics: state.metrics,
      researchRoundCount: state.researchRoundCount,
      analysisRoundCount: state.analysisRoundCount,
    },
    guidance: guidanceFrom(state),
  };
}

function normalizeHypothesisIds(
  drafts: Array<{
    id: string;
    title?: string;
    description?: string;
    confidence: number;
    supportingEvidenceIds?: string[];
    conflictingEvidenceIds?: string[];
    status?: Hypothesis["status"];
  }>,
  previous: Hypothesis[],
): typeof drafts {
  if (previous.length > 0) {
    return drafts;
  }
  return drafts.map((draft, index) => ({
    ...draft,
    id: /^H\d+$/i.test(draft.id) ? draft.id.toUpperCase() : `H${index + 1}`,
  }));
}

function withHistory(
  drafts: Array<{
    id: string;
    title?: string;
    description?: string;
    confidence: number;
    supportingEvidenceIds?: string[];
    conflictingEvidenceIds?: string[];
    status?: Hypothesis["status"];
  }>,
  previous: Hypothesis[],
  stage: "initial" | "evidence" | "experiment",
  evidence: Evidence[] = [],
): Hypothesis[] {
  const prior = new Map(previous.map((item) => [item.id, item]));
  const normalized = normalizeHypothesisIds(drafts, previous);
  return normalized.map((draft) => {
    const existing = prior.get(draft.id);
    const initialConfidence = existing?.initialConfidence ?? draft.confidence;
    const base: Hypothesis = {
      id: draft.id,
      title: draft.title || existing?.title || "Untitled hypothesis",
      description: draft.description || existing?.description || "",
      previousConfidence: existing?.confidence,
      confidence: existing?.confidence ?? draft.confidence,
      initialConfidence,
      status: draft.status ?? existing?.status ?? "possible",
      supportingEvidenceIds: draft.supportingEvidenceIds ?? existing?.supportingEvidenceIds ?? [],
      conflictingEvidenceIds: draft.conflictingEvidenceIds ?? existing?.conflictingEvidenceIds ?? [],
      neutralEvidenceIds: existing?.neutralEvidenceIds ?? [],
      confidenceHistory: existing?.confidenceHistory ?? [],
      reasoning: existing?.reasoning,
    };
    let next = appendConfidence(base, draft.confidence, existing ? stage : "initial");
    if (stage === "evidence") {
      next = {
        ...next,
        confidence: capConfidenceFromExternalEvidence(next, evidence),
      };
      next = appendConfidence(next, next.confidence, "evidence");
    }
    if (!existing && next.confidenceHistory.length === 0) {
      return appendConfidence(next, draft.confidence, "initial");
    }
    return next;
  });
}

function applyHypotheses(
  state: InvestigationState,
  drafts: Parameters<typeof withHistory>[0],
  stage: "initial" | "evidence" | "experiment" = "initial",
): InvestigationState {
  const hypotheses = withHistory(drafts, state.hypotheses, stage, state.evidence);
  let next: InvestigationState = {
    ...state,
    hypotheses,
    status: stage === "initial" ? "GENERATING_HYPOTHESES" : state.status,
    currentStep: stage === "initial" ? "Hypotheses generated" : state.currentStep,
  };
  if (stage === "initial") {
    next = setTimelineStatus(
      next,
      TIMELINE_IDS.hypotheses,
      "complete",
      hypotheses.map((item) => item.id).join(" · "),
    );
  }
  return next;
}

function applyExperimentProposal(
  state: InvestigationState,
  experiment: ProposeVerificationAction["experiment"],
  message?: string,
  userFacingReason?: string,
): InvestigationState {
  const lead = leadingHypothesis(state.hypotheses);
  const hypothesisId = experiment.hypothesisId || lead?.id || "";
  const target = state.hypotheses.find((item) => item.id === hypothesisId) ?? lead;
  const nextExperiment = {
    id: createId("exp"),
    title: experiment.title,
    description: experiment.description,
    hypothesisId,
    expectedResult: experiment.expectedResult,
    status: "proposed" as const,
    risk: experiment.risk,
    rollback:
      experiment.rollback ||
      "Restore the previous configuration if the test increases user impact.",
    confidenceBefore: target?.confidence ?? 0,
    userConfirmed: false,
    createdAt: new Date().toISOString(),
  };

  let next: InvestigationState = {
    ...state,
    experiments: [...state.experiments, nextExperiment],
    status: "AWAITING_VERIFICATION",
    currentStep: "Awaiting verification result",
    awaitingUser: true,
    error: null,
  };
  next = setTimelineStatus(
    next,
    TIMELINE_IDS.analyzing,
    "complete",
  );
  next = setTimelineStatus(
    next,
    TIMELINE_IDS.verificationProposed,
    "complete",
    nextExperiment.title,
  );
  if (message?.trim()) {
    next = addMessage(next, {
      role: "investigator",
      content: message,
      kind: "update",
    });
  }
  next = addMessage(next, {
    role: "investigator",
    content: `Can we run a controlled verification: ${nextExperiment.description}`,
    userFacingReason:
      userFacingReason ||
      "An observable, reversible test would confirm or refute the leading hypothesis. RootLens will not execute production changes.",
    kind: "question",
  });
  return withDuration(next);
}

export function startVerificationRun(
  state: InvestigationState,
  experimentId: string,
): InvestigationState {
  const experiment = state.experiments.find((item) => item.id === experimentId);
  if (!experiment || (experiment.status !== "proposed" && experiment.status !== "running")) {
    return state;
  }
  let next: InvestigationState = {
    ...state,
    experiments: state.experiments.map((item) =>
      item.id === experimentId ? { ...item, status: "running" as const } : item,
    ),
    status: "VERIFICATION_IN_PROGRESS",
    currentStep: "Waiting for observed result.",
    awaitingUser: true,
    error: null,
  };
  next = setTimelineStatus(next, TIMELINE_IDS.verificationStarted, "complete", experiment.title);
  return withDuration(next);
}

export function applyGeminiAction(
  state: InvestigationState,
  action: GeminiAction,
): InvestigationState {
  if (action.action === "ASK_CLARIFICATION") {
    let next = setStatus(state, "GATHERING_CONTEXT", "Waiting for context", true);
    if (state.hypotheses.length === 0) {
      next = recordTimeline(next, TIMELINE_IDS.context, "Context gathered", "active");
    }
    next = addMessage(next, {
      role: "investigator",
      content: action.message,
      userFacingReason: action.userFacingReason,
      kind: "question",
    });
    return withDuration({
      ...next,
      metrics: {
        ...next.metrics,
        questionsAsked: next.metrics.questionsAsked + 1,
      },
    });
  }

  if (action.action === "GENERATE_HYPOTHESES") {
    let next = applyHypotheses(state, action.hypotheses, "initial");
    next = setTimelineStatus(next, TIMELINE_IDS.context, "complete");
    next = setStatus(next, "CONTEXT_COMPLETE", "Hypotheses generated");
    if (action.message) {
      next = addMessage(next, {
        role: "investigator",
        content:
          action.message ||
          "We don’t know the root cause yet. These are competing hypotheses.",
        userFacingReason: action.userFacingReason,
        kind: "update",
      });
    }
    return withDuration({
      ...next,
      awaitingUser: false,
      error: null,
    });
  }

  if (action.action === "REQUEST_RESEARCH") {
    const queries = action.queries;
    let next = setStatus(state, "RESEARCHING", "Searching technical sources...");
    next = {
      ...next,
      researchQueries: [...state.researchQueries, ...queries.map((item) => item.query)],
      researchPlan: [...state.researchPlan, ...queries],
      awaitingUser: false,
      error: null,
    };
    next = setTimelineStatus(
      next,
      TIMELINE_IDS.queries,
      "complete",
      queries.map((item) => item.query).join(" · "),
    );
    next = setTimelineStatus(next, TIMELINE_IDS.evidence, "active", "Searching technical sources...");
    if (action.message) {
      next = addMessage(next, {
        role: "investigator",
        content: action.message,
        kind: "update",
      });
    }
    return withDuration(next);
  }

  if (action.action === "PROPOSE_VERIFICATION") {
    return applyExperimentProposal(state, action.experiment, action.message, action.userFacingReason);
  }

  if (action.action === "ANALYZE_EVIDENCE") {
    const next = applyHypotheses(state, action.hypotheses, "evidence");
    return withDuration(
      setStatus(next, "ANALYZING_EVIDENCE", "Analyzing evidence..."),
    );
  }

  if (action.action === "VERIFY_ROOT_CAUSE") {
    if (!canVerifyRootCause(state)) {
      return withDuration(
        setStatus(state, "ANALYZING_EVIDENCE", "Need controlled verification"),
      );
    }
    const matched =
      state.hypotheses.find((item) => item.id === action.rootCause.hypothesisId) ??
      state.hypotheses.find(
        (item) => item.title.toLowerCase() === action.rootCause.title.toLowerCase(),
      ) ??
      leadingHypothesis(state.hypotheses);
    const hypotheses = state.hypotheses.map((item) => {
      const isWinner = Boolean(matched && item.id === matched.id);
      const updated = isWinner
        ? appendConfidence(item, action.rootCause.confidence, "experiment", "SUPPORTED")
        : item;
      return {
        ...updated,
        status: isWinner
          ? ("verified" as const)
          : item.status === "rejected"
            ? ("rejected" as const)
            : item.confidence < 30
              ? ("rejected" as const)
              : item.status,
      };
    });
    const visible = state.evidence.filter((item) => item.evidenceRelationship === "supporting");
    let next: InvestigationState = {
      ...state,
      hypotheses,
      rootCause: {
        ...action.rootCause,
        whyBelieved:
          action.rootCause.whyBelieved.length > 0
            ? action.rootCause.whyBelieved
            : visible.slice(0, 4).map((item) => item.title),
        externalEvidence:
          action.rootCause.externalEvidence && action.rootCause.externalEvidence.length > 0
            ? action.rootCause.externalEvidence
            : visible.slice(0, 4).map((item) => item.excerpt),
        userFacts:
          action.rootCause.userFacts && action.rootCause.userFacts.length > 0
            ? action.rootCause.userFacts
            : state.messages
                .filter((message) => message.role === "user")
                .map((message) => message.content)
                .slice(0, 6),
        prevention:
          action.rootCause.prevention && action.rootCause.prevention.length > 0
            ? action.rootCause.prevention
            : action.rootCause.nextSteps,
      },
      status: "ROOT_CAUSE_VERIFIED",
      currentStep: "Root cause verified",
      awaitingUser: false,
      error: null,
      completedAt: new Date().toISOString(),
    };
    next = setTimelineStatus(next, TIMELINE_IDS.verifying, "complete");
    next = setTimelineStatus(next, TIMELINE_IDS.report, "complete");
    if (action.message) {
      next = addMessage(next, {
        role: "investigator",
        content: action.message,
        kind: "update",
      });
    }
    return withDuration({
      ...next,
      status: "REPORT_READY",
      currentStep: "Report ready",
    });
  }

  return withDuration(
    setStatus(
      {
        ...state,
        completedAt: state.rootCause ? new Date().toISOString() : state.completedAt,
      },
      state.rootCause ? "REPORT_READY" : "ANALYZING_EVIDENCE",
      state.rootCause ? "Report ready" : "Continuing investigation",
    ),
  );
}

function applyAnalysis(state: InvestigationState, result: AnalyzeResult): InvestigationState {
  let next = applyHypotheses(
    { ...state, evidence: result.evidence.length > 0 ? result.evidence : state.evidence },
    result.hypotheses,
    "evidence",
  );
  const evidence = result.evidence.length > 0 ? result.evidence : next.evidence;
  next = setTimelineStatus(
    {
      ...next,
      evidence,
      analysisRoundCount: (state.analysisRoundCount ?? 0) + 1,
      status: "ANALYZING_EVIDENCE",
      currentStep: "Evidence analyzed",
    },
    TIMELINE_IDS.analyzing,
    "complete",
  );

  if (result.message) {
    next = addMessage(next, {
      role: "investigator",
      content: result.message,
      kind: "update",
    });
  }

  if (result.nextAction === "VERIFY_ROOT_CAUSE" && result.rootCause && canVerifyRootCause(next)) {
    return applyGeminiAction(next, {
      action: "VERIFY_ROOT_CAUSE",
      rootCause: result.rootCause,
      message: result.message,
    });
  }

  if (result.nextAction === "PROPOSE_VERIFICATION" || result.experiment) {
    if (result.experiment) {
      return applyExperimentProposal(
        next,
        result.experiment,
        undefined,
        result.userFacingReason,
      );
    }
    return withDuration(setStatus(next, "ANALYZING_EVIDENCE", "Preparing verification"));
  }

  if (result.nextAction === "ASK_CLARIFICATION") {
    if (!result.message) {
      return withDuration(setStatus(next, "GATHERING_CONTEXT", "Need additional confirmation"));
    }
    return withDuration({
      ...setStatus(next, "GATHERING_CONTEXT", "Waiting for context", true),
      metrics: {
        ...next.metrics,
        questionsAsked: next.metrics.questionsAsked + 1,
      },
    });
  }

  if (result.nextAction === "REQUEST_RESEARCH") {
    return withDuration(setStatus(next, "RESEARCHING", "Searching technical sources..."));
  }

  return withDuration(setStatus(next, "ANALYZING_EVIDENCE", "Preparing verification"));
}

function fallbackQueries(state: InvestigationState): ResearchQuery[] {
  const active = state.hypotheses
    .filter((item) => item.status !== "rejected" && item.status !== "verified")
    .slice(0, 3);
  if (active.length === 0) {
    return [];
  }
  return active
    .flatMap((item) => [
      {
        query: `${item.title} production incident mechanism`,
        hypothesisId: item.id,
      },
      {
        query: `${item.title} ${item.description}`.slice(0, 180),
        hypothesisId: item.id,
      },
    ])
    .slice(0, 6);
}

async function runResearch(
  state: InvestigationState,
  queries: ResearchQuery[],
  services: InvestigationServices,
  onUpdate: (state: InvestigationState) => void,
): Promise<InvestigationState> {
  if ((state.researchRoundCount ?? 0) >= MAX_RESEARCH_ROUNDS) {
    return withDuration(setStatus(state, "ANALYZING_EVIDENCE", "Preparing verification"));
  }

  const plan = queries.length > 0 ? queries : fallbackQueries(state);
  let next = setStatus(state, "RESEARCHING", "Searching technical sources...");
  next = {
    ...next,
    researchQueries: [
      ...state.researchQueries,
      ...plan.map((item) => item.query).filter((query) => !state.researchQueries.includes(query)),
    ],
    researchPlan: [...state.researchPlan, ...plan],
    awaitingUser: false,
  };
  next = setTimelineStatus(next, TIMELINE_IDS.queries, "complete");
  next = setTimelineStatus(next, TIMELINE_IDS.evidence, "active", "Searching technical sources...");
  onUpdate(next);

  const response = await services.research({
    incident: next.incident,
    queries: plan,
    hypotheses: next.hypotheses,
  });

  if (response.error && response.evidence.length === 0) {
    return failInvestigation(next, response.error);
  }

  const evidence: Evidence[] = mergeEvidence(next.evidence, response.evidence);
  const found = response.evidence.length;
  next = setTimelineStatus(
    {
      ...next,
      evidence,
      researchMode: response.mode,
      researchRoundCount: (next.researchRoundCount ?? 0) + 1,
      currentStep:
        found > 0 ? `Found ${found} sources` : "No relevant external evidence found.",
    },
    TIMELINE_IDS.evidence,
    "complete",
    found > 0 ? `Found ${found} sources` : "No relevant external evidence found.",
  );
  if (found === 0) {
    next = addMessage(next, {
      role: "investigator",
      content:
        "No relevant external evidence found. External research is inconclusive. We will continue from production facts and a controlled test.",
      kind: "update",
    });
  }
  onUpdate(next);

  next = setTimelineStatus(
    setStatus(next, "ANALYZING_EVIDENCE", "Analyzing evidence..."),
    TIMELINE_IDS.analyzing,
    "active",
  );
  onUpdate(next);

  const analysis = await services.analyze({
    incident: next.incident,
    messages: next.messages,
    hypotheses: next.hypotheses,
    evidence: next.evidence,
    experiments: next.experiments,
    guidance: guidanceFrom(next),
  });

  next = applyAnalysis(next, analysis);
  onUpdate(next);
  return next;
}

function blockedForUser(state: InvestigationState): boolean {
  if (state.awaitingUser) {
    return true;
  }
  if (state.status === "AWAITING_VERIFICATION" || state.status === "VERIFICATION_IN_PROGRESS") {
    return true;
  }
  return Boolean(activeExperiment(state));
}

export async function continueInvestigation(
  state: InvestigationState,
  services: InvestigationServices,
  onUpdate: (state: InvestigationState) => void,
): Promise<InvestigationState> {
  let current = withDuration({ ...state, error: null });
  if (!blockedForUser(current)) {
    current = { ...current, awaitingUser: false };
  }
  onUpdate(current);

  for (let step = 0; step < MAX_ENGINE_STEPS; step += 1) {
    if (current.status === "REPORT_READY" || current.status === "ROOT_CAUSE_VERIFIED" || current.status === "FAILED") {
      return current;
    }
    if (blockedForUser(current)) {
      if (activeExperiment(current) && current.status !== "VERIFICATION_IN_PROGRESS") {
        current = setStatus(current, "AWAITING_VERIFICATION", "Awaiting verification result", true);
      }
      onUpdate(current);
      return current;
    }

    try {
      if (
        current.status === "RESEARCHING" &&
        current.hypotheses.length > 0 &&
        (current.researchRoundCount ?? 0) < MAX_RESEARCH_ROUNDS
      ) {
        const plan =
          current.researchPlan.slice(-6).length > 0
            ? current.researchPlan.slice(-6)
            : fallbackQueries(current);
        current = await runResearch(current, plan, services, onUpdate);
        continue;
      }

      const action = await services.investigate(toInvestigatePayload(current));

      if (action.action === "VERIFY_ROOT_CAUSE" && !canVerifyRootCause(current)) {
        current = applyGeminiAction(current, action);
        if (current.status !== "REPORT_READY") {
          const followUp = await services.investigate({
            ...toInvestigatePayload(current),
            guidance: {
              ...guidanceFrom(current),
              preferredAction: "PROPOSE_VERIFICATION",
              note: "Do not verify yet. Propose a reversible controlled verification experiment for the current leading hypothesis. Do not mark root cause verified.",
            },
          });
          current = applyGeminiAction(current, followUp);
          onUpdate(current);
          if (blockedForUser(current) || current.status === "REPORT_READY") {
            return current;
          }
          continue;
        }
        onUpdate(current);
        return current;
      }

      current = applyGeminiAction(current, action);
      onUpdate(current);

      if (action.action === "ASK_CLARIFICATION" || action.action === "PROPOSE_VERIFICATION") {
        return current;
      }

      if (action.action === "REQUEST_RESEARCH") {
        current = await runResearch(current, action.queries, services, onUpdate);
        continue;
      }

      if (action.action === "VERIFY_ROOT_CAUSE" || action.action === "COMPLETE") {
        return current;
      }

      if (action.action === "GENERATE_HYPOTHESES") {
        const followUp = await services.investigate(toInvestigatePayload(current));
        if (followUp.action === "REQUEST_RESEARCH") {
          current = applyGeminiAction(current, followUp);
          onUpdate(current);
          current = await runResearch(current, followUp.queries, services, onUpdate);
          continue;
        }
        if (
          followUp.action === "ASK_CLARIFICATION" ||
          followUp.action === "PROPOSE_VERIFICATION" ||
          followUp.action === "VERIFY_ROOT_CAUSE" ||
          followUp.action === "COMPLETE"
        ) {
          current = applyGeminiAction(current, followUp);
          onUpdate(current);
          return current;
        }
        current = await runResearch(current, fallbackQueries(current), services, onUpdate);
        continue;
      }
    } catch (error) {
      current = failInvestigation(
        current,
        toUserMessage(error, "Investigation reasoning temporarily unavailable."),
      );
      onUpdate(current);
      return current;
    }
  }

  return withDuration(current);
}

export async function startInvestigation(
  incident: string,
  services: InvestigationServices,
  onUpdate: (state: InvestigationState) => void,
): Promise<InvestigationState> {
  const initial = setStatus(createInvestigation(incident), "GATHERING_CONTEXT", "Gathering context");
  onUpdate(initial);
  return continueInvestigation(initial, services, onUpdate);
}

export async function submitUserMessage(
  state: InvestigationState,
  message: string,
  services: InvestigationServices,
  onUpdate: (state: InvestigationState) => void,
): Promise<InvestigationState> {
  const trimmed = message.trim();
  if (!trimmed) {
    return failInvestigation(state, "Enter a response before continuing.");
  }
  let next = addMessage(state, { role: "user", content: trimmed });
  next = setStatus(next, "GATHERING_CONTEXT", "Processing response");
  next = { ...next, awaitingUser: false, error: null };
  onUpdate(next);
  return continueInvestigation(next, services, onUpdate);
}

export async function submitExperimentResult(
  state: InvestigationState,
  experimentId: string,
  actualResult: string,
  services: InvestigationServices,
  onUpdate: (state: InvestigationState) => void,
): Promise<InvestigationState> {
  const experiment = state.experiments.find((item) => item.id === experimentId);
  if (!experiment) {
    return failInvestigation(state, "The verification test is missing.");
  }
  const observed = actualResult.trim();
  if (!observed) {
    return failInvestigation(state, "Describe what you observed before continuing.");
  }

  const last = state.messages[state.messages.length - 1];
  let current =
    last?.role === "user" && last.content.trim() === observed
      ? state
      : addMessage(state, {
          role: "user",
          content: observed,
        });
  current = {
    ...current,
    status: "VERIFICATION_COMPLETED",
    currentStep: "Analyzing result...",
    awaitingUser: false,
    error: null,
    experiments: current.experiments.map((item) =>
      item.id === experimentId
        ? { ...item, actualResult: observed, status: "completed" as const }
        : item,
    ),
  };
  current = recordTimeline(
    current,
    `${TIMELINE_IDS.verificationResult}-${experimentId}`,
    "Verification result received",
    "complete",
    "Observed result recorded",
  );
  onUpdate(current);

  try {
    const analysis = await services.analyzeExperiment({
      incident: current.incident,
      messages: current.messages,
      hypotheses: current.hypotheses,
      evidence: current.evidence,
      experiment: { ...experiment, actualResult: observed },
      actualResult: observed,
    });

    const outcome = analysis.outcome;
    const mappedStatus = outcome === "REJECTED" && /fail|error|worse/i.test(observed)
      ? ("completed" as const)
      : ("completed" as const);

    current = {
      ...current,
      experiments: current.experiments.map((item) =>
        item.id === experimentId
          ? {
              ...item,
              actualResult: observed,
              status: mappedStatus,
              outcome,
              confidenceAfter: analysis.confidenceAfter,
              confidenceDelta: analysis.confidenceDelta,
              userConfirmed: outcome === "SUPPORTED",
              interpretation: analysis.interpretation,
              nextHypothesisId: analysis.nextHypothesisId,
              completedAt: new Date().toISOString(),
            }
          : item,
      ),
    };

    const targetId = experiment.hypothesisId;
    const nextLeadId =
      analysis.nextHypothesisId ||
      leadingOpenHypothesis(
        current.hypotheses.map((item) =>
          item.id === targetId && outcome === "REJECTED"
            ? { ...item, status: "rejected" as const, confidence: analysis.confidenceAfter }
            : item,
        ),
      )?.id;

    current = {
      ...current,
      hypotheses: current.hypotheses.map((item) => {
        if (item.id !== targetId) {
          if (outcome === "REJECTED" && item.id === nextLeadId) {
            const bumped = Math.min(70, item.confidence + 8);
            return appendConfidence(
              { ...item, status: "investigating" },
              bumped,
              "evidence",
            );
          }
          return item;
        }
        const updated = appendConfidence(item, analysis.confidenceAfter, "experiment", outcome);
        return {
          ...updated,
          status:
            outcome === "SUPPORTED"
              ? "supported"
              : outcome === "REJECTED"
                ? "rejected"
                : "investigating",
          reasoning: analysis.interpretation,
        };
      }),
    };

    current = recordTimeline(
      current,
      `${TIMELINE_IDS.hypothesisUpdated}-${experimentId}`,
      "Hypothesis updated",
      "complete",
      analysis.interpretation,
    );

    current = addMessage(current, {
      role: "investigator",
      content: analysis.interpretation,
      kind: "update",
    });
    onUpdate(current);

    if (outcome === "SUPPORTED" && analysis.nextAction === "VERIFY_ROOT_CAUSE" && analysis.rootCause) {
      if (canVerifyRootCause(current)) {
        current = applyGeminiAction(current, {
          action: "VERIFY_ROOT_CAUSE",
          rootCause: analysis.rootCause,
          message: analysis.interpretation,
        });
        onUpdate(current);
        return current;
      }
    }

    if (outcome === "SUPPORTED" && canVerifyRootCause(current)) {
      const followUp = await services.investigate({
        ...toInvestigatePayload(current),
        guidance: {
          ...guidanceFrom(current),
          preferredAction: "VERIFY_ROOT_CAUSE",
          experimentConfirmed: true,
          note: "A controlled verification supported the leading hypothesis. Produce the root-cause report. Do not invent production facts.",
        },
      });
      current = applyGeminiAction(current, followUp);
      onUpdate(current);
      return current;
    }

    current = setStatus(current, "ANALYZING_EVIDENCE", "Selecting next hypothesis");
    current = { ...current, awaitingUser: false };
    const followUp = await services.investigate({
      ...toInvestigatePayload(current),
      guidance: {
        ...guidanceFrom(current),
        preferredAction: "PROPOSE_VERIFICATION",
        lastOutcome: outcome,
        note:
          outcome === "REJECTED"
            ? `Hypothesis ${targetId} was rejected by verification. Do not finish. Select the next strongest hypothesis (${nextLeadId || "next open hypothesis"}) and propose a new reversible test. Do not mark root cause verified.`
            : "The verification was inconclusive. Propose a better reversible test for the leading remaining hypothesis. Do not verify yet.",
      },
    });
    current = applyGeminiAction(current, followUp);
    onUpdate(current);
    if (blockedForUser(current) || current.status === "REPORT_READY") {
      return current;
    }
    return continueInvestigation(current, services, onUpdate);
  } catch (error) {
    current = failInvestigation(
      current,
      toUserMessage(error, "Investigation reasoning temporarily unavailable."),
    );
    onUpdate(current);
    return current;
  }
}

export { reconcileInvestigation };
