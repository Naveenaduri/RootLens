import type {
  AnalyzeEvidenceAction,
  AnalyzeNextAction,
  AnalyzeResult,
  Evidence,
  EvidenceAssessment,
  EvidenceRelationship,
  EvidenceSynthesis,
  ExperimentAnalysisResult,
  ExperimentOutcome,
  ExperimentRisk,
  GeminiAction,
  Hypothesis,
  HypothesisStatus,
  ProposeVerificationAction,
  ResearchQuery,
  RootCause,
} from "@/types/investigation";
import { AppError } from "@/lib/errors";
import { applyEvidenceAssessmentsToEvidence, outcomeFromLegacy, syncHypothesisEvidence } from "@/lib/investigation/selectors";
import {
  asBoolean,
  asNumber,
  asString,
  asStringArray,
  extractJson,
  isRecord,
  normalizeConfidence,
} from "@/lib/validation";

const ACTIONS = new Set([
  "ASK_CLARIFICATION",
  "GENERATE_HYPOTHESES",
  "REQUEST_RESEARCH",
  "ANALYZE_EVIDENCE",
  "PROPOSE_VERIFICATION",
  "VERIFY_ROOT_CAUSE",
  "COMPLETE",
]);

function parseHypothesisStatus(value: unknown): HypothesisStatus {
  if (value === "likely") {
    return "supported";
  }
  if (value === "unlikely") {
    return "rejected";
  }
  if (
    value === "possible" ||
    value === "investigating" ||
    value === "supported" ||
    value === "conflicted" ||
    value === "rejected" ||
    value === "verified"
  ) {
    return value;
  }
  return "possible";
}

function parseNextAction(value: unknown): AnalyzeNextAction | undefined {
  if (
    value === "ASK_CLARIFICATION" ||
    value === "REQUEST_RESEARCH" ||
    value === "PROPOSE_VERIFICATION" ||
    value === "VERIFY_ROOT_CAUSE"
  ) {
    return value;
  }
  return undefined;
}

function parseRisk(value: unknown): ExperimentRisk {
  if (value === "low" || value === "medium" || value === "high") {
    return value;
  }
  return "medium";
}

export function parseRelationship(value: unknown): EvidenceRelationship {
  if (value === "supporting" || value === "conflicting" || value === "neutral" || value === "irrelevant") {
    return value;
  }
  if (value === "contradicting") {
    return "conflicting";
  }
  return "neutral";
}

export function parseResearchQueries(value: unknown, fallbackHypothesisId = ""): ResearchQuery[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.flatMap((item) => {
    if (typeof item === "string" && item.trim()) {
      return [{ query: item.trim().slice(0, 240), hypothesisId: fallbackHypothesisId }];
    }
    if (!isRecord(item)) {
      return [];
    }
    const query = asString(item.query) || asString(item.text);
    if (!query) {
      return [];
    }
    return [
      {
        query: query.slice(0, 240),
        hypothesisId: asString(item.hypothesisId, fallbackHypothesisId),
      },
    ];
  });
}

export function parseHypothesisDrafts(value: unknown): Array<{
  id: string;
  title: string;
  description: string;
  confidence: number;
  supportingEvidenceIds: string[];
  conflictingEvidenceIds: string[];
  status: HypothesisStatus;
}> {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.flatMap((item, index) => {
    if (!isRecord(item)) {
      return [];
    }
    const title = asString(item.title);
    if (!title) {
      return [];
    }
    const rawId = asString(item.id);
    return [
      {
        id: rawId || `H${index + 1}`,
        title: title.slice(0, 160),
        description: asString(item.description).slice(0, 800),
        confidence: normalizeConfidence(item.confidence),
        supportingEvidenceIds: asStringArray(item.supportingEvidenceIds),
        conflictingEvidenceIds: asStringArray(item.conflictingEvidenceIds),
        status: parseHypothesisStatus(item.status),
      },
    ];
  });
}

export function parseExperimentDraft(
  value: unknown,
): ProposeVerificationAction["experiment"] | null {
  if (!isRecord(value)) {
    return null;
  }
  const title = asString(value.title);
  const description = asString(value.description);
  const expectedResult = asString(value.expectedResult);
  const hypothesisId = asString(value.hypothesisId);
  if (!title || !description || !expectedResult) {
    return null;
  }
  return {
    title: title.slice(0, 180),
    description: description.slice(0, 800),
    hypothesisId,
    expectedResult: expectedResult.slice(0, 600),
    risk: parseRisk(value.risk),
    rollback: asString(value.rollback).slice(0, 400) || undefined,
  };
}

function parseRootCause(value: unknown): RootCause {
  if (!isRecord(value)) {
    throw new AppError("Root cause was missing from the investigator response.", "INVALID_ROOT_CAUSE", 502);
  }
  const title = asString(value.title);
  const whatHappened = asString(value.whatHappened);
  const recommendedFix = asString(value.recommendedFix);
  if (!title || !whatHappened || !recommendedFix) {
    throw new AppError("Root cause was incomplete.", "INVALID_ROOT_CAUSE", 502);
  }
  const nextSteps = asStringArray(value.nextSteps).slice(0, 6);
  const prevention = asStringArray(value.prevention).slice(0, 6);
  return {
    title: title.slice(0, 180),
    confidence: normalizeConfidence(value.confidence),
    whatHappened: whatHappened.slice(0, 1200),
    whyBelieved: asStringArray(value.whyBelieved).slice(0, 6),
    recommendedFix: recommendedFix.slice(0, 800),
    nextSteps,
    prevention: prevention.length > 0 ? prevention : nextSteps,
    hypothesisId: asString(value.hypothesisId) || undefined,
    trigger: asString(value.trigger) || undefined,
    impact: asString(value.impact) || undefined,
    verificationSummary: asString(value.verificationSummary) || undefined,
    userFacts: asStringArray(value.userFacts).slice(0, 8),
    externalEvidence: asStringArray(value.externalEvidence).slice(0, 8),
    inference: asStringArray(value.inference).slice(0, 6),
  };
}

function parseAssessments(value: unknown): EvidenceAssessment[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.flatMap((item) => {
    if (!isRecord(item)) {
      return [];
    }
    const id = asString(item.id);
    if (!id) {
      return [];
    }
    return [
      {
        id,
        hypothesisId: asString(item.hypothesisId) || undefined,
        evidenceRelationship: parseRelationship(item.evidenceRelationship),
        relationshipReason: asString(item.relationshipReason).slice(0, 280),
        relevance: normalizeConfidence(item.relevance),
        relevant: asBoolean(item.relevant, true),
      },
    ];
  });
}

function parseSynthesis(value: unknown): EvidenceSynthesis | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  return {
    sources: asNumber(value.sources),
    supporting: asNumber(value.supporting),
    conflicting: asNumber(value.conflicting),
    neutral: asNumber(value.neutral),
    irrelevant: asNumber(value.irrelevant),
    strongSupportFor: asString(value.strongSupportFor) || undefined,
    note: asString(value.note) || undefined,
  };
}

export function applyEvidenceAssessments(
  evidence: Evidence[],
  assessments: EvidenceAssessment[],
): Evidence[] {
  return applyEvidenceAssessmentsToEvidence(evidence, assessments);
}

export function parseGeminiAction(raw: string): GeminiAction {
  const parsed = extractJson(raw);
  if (!isRecord(parsed)) {
    throw new AppError("Investigation reasoning temporarily unavailable.", "INVALID_ACTION", 502);
  }
  const action = asString(parsed.action);
  if (!ACTIONS.has(action)) {
    throw new AppError("Investigation reasoning temporarily unavailable.", "UNKNOWN_ACTION", 502);
  }

  const message = asString(parsed.message);
  const userFacingReason = asString(parsed.userFacingReason);

  if (action === "ASK_CLARIFICATION") {
    if (!message) {
      throw new AppError("The investigator asked an empty question.", "EMPTY_QUESTION", 502);
    }
    return {
      action,
      message,
      userFacingReason:
        userFacingReason || "This fact helps distinguish competing failure mechanisms.",
    };
  }

  if (action === "GENERATE_HYPOTHESES") {
    const hypotheses = parseHypothesisDrafts(parsed.hypotheses)
      .slice(0, 4)
      .map((item, index) => ({
        ...item,
        id: /^H\d+$/i.test(item.id) ? item.id.toUpperCase() : `H${index + 1}`,
      }));
    if (hypotheses.length < 3) {
      throw new AppError("The investigator did not produce enough competing hypotheses.", "FEW_HYPOTHESES", 502);
    }
    return {
      action,
      message:
        message ||
        "We don’t know the root cause yet. These are competing hypotheses — next I’ll gather mechanism-specific evidence.",
      userFacingReason,
      hypotheses,
    };
  }

  if (action === "REQUEST_RESEARCH") {
    const queries = parseResearchQueries(parsed.queries).slice(0, 8);
    if (queries.length === 0) {
      throw new AppError("The investigator requested research without queries.", "EMPTY_QUERIES", 502);
    }
    return {
      action,
      message: message || "I’m searching technical sources for each hypothesis.",
      userFacingReason,
      queries,
    };
  }

  if (action === "PROPOSE_VERIFICATION") {
    const experiment = parseExperimentDraft(parsed.experiment);
    if (!experiment) {
      throw new AppError("The investigator proposed an incomplete verification test.", "INVALID_EXPERIMENT", 502);
    }
    return {
      action,
      message:
        message ||
        `Can we run a controlled verification: ${experiment.description}`,
      userFacingReason:
        userFacingReason || "An observable, reversible test would confirm or refute the leading hypothesis.",
      experiment,
    };
  }

  if (action === "ANALYZE_EVIDENCE") {
    const hypotheses = parseHypothesisDrafts(parsed.hypotheses);
    const result: AnalyzeEvidenceAction = {
      action,
      message,
      userFacingReason,
      hypotheses,
      evidenceAssessments: parseAssessments(parsed.evidenceAssessments),
      evidenceSufficient: asBoolean(parsed.evidenceSufficient),
      nextAction: parseNextAction(parsed.nextAction),
      queries: parseResearchQueries(parsed.queries),
      experiment: parseExperimentDraft(parsed.experiment) ?? undefined,
      synthesis: parseSynthesis(parsed.synthesis),
    };
    return result;
  }

  if (action === "VERIFY_ROOT_CAUSE") {
    return {
      action,
      message: message || "Root cause verified.",
      userFacingReason,
      rootCause: parseRootCause(parsed.rootCause),
    };
  }

  return {
    action: "COMPLETE",
    message: message || "Investigation complete.",
  };
}

export function parseAnalyzeResult(
  raw: string,
  existing: Hypothesis[],
  evidence: Evidence[],
): AnalyzeResult {
  const parsed = extractJson(raw);
  if (!isRecord(parsed)) {
    throw new AppError("Investigation reasoning temporarily unavailable.", "INVALID_ANALYSIS", 502);
  }
  const drafts = parseHypothesisDrafts(parsed.hypotheses);
  const byId = new Map(existing.map((item) => [item.id, item]));
  const assessments = parseAssessments(parsed.evidenceAssessments);
  const scoredEvidence = applyEvidenceAssessments(evidence, assessments);

  const hypotheses: Hypothesis[] = syncHypothesisEvidence(
    (drafts.length > 0 ? drafts : existing).map((draft) => {
      const previous = byId.get(draft.id);
      return {
        id: draft.id,
        title: draft.title || previous?.title || "Untitled hypothesis",
        description: draft.description || previous?.description || "",
        previousConfidence: previous?.confidence,
        confidence: draft.confidence,
        initialConfidence: previous?.initialConfidence ?? previous?.confidence ?? draft.confidence,
        status: draft.status || previous?.status || "investigating",
        supportingEvidenceIds: [],
        conflictingEvidenceIds: [],
        neutralEvidenceIds: [],
        confidenceHistory: previous?.confidenceHistory ?? [],
        reasoning: previous?.reasoning,
      };
    }),
    scoredEvidence,
  );

  if (hypotheses.length === 0) {
    throw new AppError("Evidence analysis did not include hypotheses.", "EMPTY_ANALYSIS", 502);
  }

  const nextAction = parseNextAction(parsed.nextAction) ?? "PROPOSE_VERIFICATION";

  let rootCause: RootCause | undefined;
  if (parsed.rootCause && isRecord(parsed.rootCause)) {
    try {
      rootCause = parseRootCause(parsed.rootCause);
    } catch {
      rootCause = undefined;
    }
  }

  return {
    hypotheses,
    evidence: scoredEvidence,
    evidenceSufficient: asBoolean(parsed.evidenceSufficient, nextAction === "VERIFY_ROOT_CAUSE"),
    nextAction,
    message: asString(parsed.message) || undefined,
    userFacingReason: asString(parsed.userFacingReason) || undefined,
    queries: parseResearchQueries(parsed.queries),
    rootCause,
    experiment: parseExperimentDraft(parsed.experiment) ?? undefined,
  };
}

function parseOutcome(value: unknown, fallbackText = ""): ExperimentOutcome {
  const raw = asString(value);
  if (raw === "SUPPORTED" || raw === "REJECTED" || raw === "INCONCLUSIVE") {
    return raw;
  }
  if (raw) {
    return outcomeFromLegacy(raw);
  }
  return outcomeFromLegacy(fallbackText);
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function parseExperimentAnalysis(
  raw: string,
  fallbackBefore: number,
): ExperimentAnalysisResult {
  const parsed = extractJson(raw);
  if (!isRecord(parsed)) {
    throw new AppError("Investigation reasoning temporarily unavailable.", "INVALID_EXPERIMENT_ANALYSIS", 502);
  }
  const outcome = parseOutcome(parsed.outcome || parsed.result);
  const interpretation =
    asString(parsed.reasoning) || asString(parsed.interpretation);
  if (!interpretation) {
    throw new AppError("Investigation reasoning temporarily unavailable.", "INVALID_EXPERIMENT_ANALYSIS", 502);
  }

  let rootCause: RootCause | undefined;
  if (parsed.rootCause && isRecord(parsed.rootCause)) {
    try {
      rootCause = parseRootCause(parsed.rootCause);
    } catch {
      rootCause = undefined;
    }
  }

  const drafts = parseHypothesisDrafts(parsed.hypotheses);
  const before = normalizeConfidence(parsed.confidenceBefore) || fallbackBefore;
  let delta = asNumber(parsed.confidenceDelta, 0);
  let after = parsed.confidenceAfter === undefined ? before + delta : normalizeConfidence(parsed.confidenceAfter);

  if (outcome === "REJECTED") {
    if (delta >= 0) {
      delta = -30;
    }
    after = clamp(Math.min(after, before + delta, 18), 5, Math.max(5, before - 15));
  } else if (outcome === "SUPPORTED") {
    if (delta <= 0) {
      delta = 20;
    }
    after = clamp(Math.max(after, before + 10), before, 98);
  } else {
    after = clamp(after, 5, 70);
  }

  const nextAction =
    parseNextAction(parsed.nextAction) ??
    (outcome === "SUPPORTED" ? "VERIFY_ROOT_CAUSE" : "PROPOSE_VERIFICATION");

  return {
    outcome,
    confidenceBefore: before,
    confidenceAfter: after,
    confidenceDelta: after - before,
    interpretation: interpretation.slice(0, 800),
    nextAction: outcome === "REJECTED" ? "PROPOSE_VERIFICATION" : nextAction,
    nextHypothesisId: asString(parsed.nextHypothesisId) || undefined,
    rootCause: outcome === "SUPPORTED" ? rootCause : undefined,
    hypotheses: drafts.map((draft) => ({
      ...draft,
      initialConfidence: draft.confidence,
      neutralEvidenceIds: [],
      confidenceHistory: [],
    })),
  };
}
