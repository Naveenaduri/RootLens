import { AppError } from "@/lib/errors";
import type {
  AnalyzeRequestBody,
  ConfidencePoint,
  Evidence,
  EvidenceRelationship,
  Hypothesis,
  InvestigateRequestBody,
  InvestigationStatus,
  Message,
  ResearchQuery,
  ResearchRequestBody,
  VerificationExperiment,
  VerifyRequestBody,
} from "@/types/investigation";

export function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

export function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value.trim() : fallback;
}

export function asNumber(value: unknown, fallback = 0): number {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) {
    return Number(value);
  }
  return fallback;
}

export function asBoolean(value: unknown, fallback = false): boolean {
  return typeof value === "boolean" ? value : fallback;
}

export function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter(Boolean);
}

export function isValidHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

export function normalizeConfidence(value: unknown): number {
  const n = asNumber(value, 0);
  if (n > 0 && n <= 1) {
    return Math.round(n * 100);
  }
  return Math.max(0, Math.min(100, Math.round(n)));
}

function requireIncident(value: unknown): string {
  const incident = asString(value);
  if (!incident) {
    throw new AppError("Describe the incident before investigating.", "EMPTY_INCIDENT", 400);
  }
  if (incident.length > 4000) {
    throw new AppError("Incident description is too long.", "INCIDENT_TOO_LONG", 400);
  }
  return incident;
}

function sanitizeMessages(value: unknown): Message[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.flatMap((item) => {
    if (!isRecord(item)) {
      return [];
    }
    const content = asString(item.content);
    const role = item.role === "user" || item.role === "investigator" ? item.role : null;
    if (!content || !role) {
      return [];
    }
    return [
      {
        id: asString(item.id, "msg"),
        role,
        content: content.slice(0, 4000),
        userFacingReason: asString(item.userFacingReason) || undefined,
        kind:
          item.kind === "question" || item.kind === "update" || item.kind === "system"
            ? item.kind
            : undefined,
        createdAt: asString(item.createdAt, new Date().toISOString()),
      },
    ];
  });
}

function sanitizeConfidenceHistory(value: unknown): ConfidencePoint[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.flatMap((item) => {
    if (!isRecord(item)) {
      return [];
    }
    const stage =
      item.stage === "initial" || item.stage === "evidence" || item.stage === "experiment"
        ? item.stage
        : "initial";
    return [
      {
        value: normalizeConfidence(item.value),
        stage,
        label: asString(item.label, stage),
        at: asString(item.at, new Date().toISOString()),
      },
    ];
  });
}

function sanitizeHypotheses(value: unknown): Hypothesis[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.flatMap((item) => {
    if (!isRecord(item)) {
      return [];
    }
    const title = asString(item.title);
    if (!title) {
      return [];
    }
    const status =
      item.status === "possible" ||
      item.status === "investigating" ||
      item.status === "supported" ||
      item.status === "conflicted" ||
      item.status === "rejected" ||
      item.status === "verified"
        ? item.status
        : item.status === "likely"
          ? "supported"
          : item.status === "unlikely"
            ? "rejected"
            : "possible";
    const confidence = normalizeConfidence(item.confidence);
    const history = sanitizeConfidenceHistory(item.confidenceHistory);
    const initialConfidence =
      item.initialConfidence === undefined
        ? confidence
        : normalizeConfidence(item.initialConfidence);
    return [
      {
        id: asString(item.id, title),
        title: title.slice(0, 160),
        description: asString(item.description).slice(0, 800),
        confidence,
        initialConfidence,
        previousConfidence:
          item.previousConfidence === undefined
            ? undefined
            : normalizeConfidence(item.previousConfidence),
        status,
        supportingEvidenceIds: asStringArray(item.supportingEvidenceIds),
        conflictingEvidenceIds: asStringArray(item.conflictingEvidenceIds),
        neutralEvidenceIds: asStringArray(item.neutralEvidenceIds),
        reasoning: asString(item.reasoning) || undefined,
        confidenceHistory:
          history.length > 0
            ? history
            : [
                {
                  value: confidence,
                  stage: "initial",
                  label: "Initial hypothesis",
                  at: new Date().toISOString(),
                },
              ],
      },
    ];
  });
}

function parseRelationship(value: unknown): EvidenceRelationship | undefined {
  if (
    value === "supporting" ||
    value === "conflicting" ||
    value === "neutral" ||
    value === "irrelevant"
  ) {
    return value;
  }
  if (value === "contradicting") {
    return "conflicting";
  }
  return undefined;
}

function sanitizeEvidence(value: unknown): Evidence[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.flatMap((item) => {
    if (!isRecord(item)) {
      return [];
    }
    const url = asString(item.url);
    const title = asString(item.title);
    if (!title || !isValidHttpUrl(url)) {
      return [];
    }
    const sourceType =
      item.sourceType === "documentation" ||
      item.sourceType === "github" ||
      item.sourceType === "stackoverflow" ||
      item.sourceType === "engineering_blog" ||
      item.sourceType === "article" ||
      item.sourceType === "other"
        ? item.sourceType
        : "other";
    const relationship =
      parseRelationship(item.evidenceRelationship) ||
      parseRelationship(item.relationship) ||
      (item.relation === "supporting" ||
      item.relation === "conflicting" ||
      item.relation === "neutral" ||
      item.relation === "contradicting" ||
      item.relation === "irrelevant"
        ? parseRelationship(item.relation)
        : undefined);
    const hypothesisIds = [
      ...asStringArray(item.hypothesisIds),
      asString(item.hypothesisId),
    ].filter(Boolean);
    return [
      {
        id: asString(item.id, url),
        title: title.slice(0, 240),
        url,
        source: asString(item.source, "source"),
        excerpt: asString(item.excerpt).slice(0, 600),
        relevance: normalizeConfidence(item.relevance ?? item.relevanceScore),
        sourceType,
        query: asString(item.query),
        hypothesisId: hypothesisIds[0] || undefined,
        hypothesisIds: [...new Set(hypothesisIds)],
        evidenceRelationship: relationship,
        relationshipReason:
          asString(item.relationshipReason) || asString(item.whyItMatters) || undefined,
        suppressed: asBoolean(item.suppressed, relationship === "irrelevant"),
        weight: item.weight === undefined ? undefined : asNumber(item.weight),
      },
    ];
  });
}

export function parseResearchQueries(value: unknown): ResearchQuery[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.flatMap((item) => {
    if (typeof item === "string" && item.trim()) {
      return [{ query: item.trim().slice(0, 240), hypothesisId: "" }];
    }
    if (!isRecord(item)) {
      return [];
    }
    const query = asString(item.query);
    if (!query) {
      return [];
    }
    return [{ query: query.slice(0, 240), hypothesisId: asString(item.hypothesisId) }];
  });
}

function sanitizeExperiments(value: unknown): VerificationExperiment[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.flatMap((item) => {
    if (!isRecord(item)) {
      return [];
    }
    const title = asString(item.title);
    if (!title) {
      return [];
    }
    const status =
      item.status === "proposed" ||
      item.status === "running" ||
      item.status === "completed" ||
      item.status === "failed"
        ? item.status
        : item.status === "awaiting_user"
          ? "running"
          : item.status === "confirmed" || item.status === "inconclusive"
            ? "completed"
            : "proposed";
    const outcome =
      item.outcome === "SUPPORTED" || item.outcome === "REJECTED" || item.outcome === "INCONCLUSIVE"
        ? item.outcome
        : item.status === "confirmed"
          ? "SUPPORTED"
          : item.status === "failed"
            ? "REJECTED"
            : item.status === "inconclusive"
              ? "INCONCLUSIVE"
              : undefined;
    const risk =
      item.risk === "low" || item.risk === "medium" || item.risk === "high" ? item.risk : "medium";
    return [
      {
        id: asString(item.id, title),
        title: title.slice(0, 180),
        description: asString(item.description).slice(0, 800),
        hypothesisId: asString(item.hypothesisId),
        expectedResult: asString(item.expectedResult).slice(0, 600),
        actualResult: asString(item.actualResult) || undefined,
        status,
        outcome,
        risk,
        rollback: asString(item.rollback) || undefined,
        confidenceBefore: normalizeConfidence(item.confidenceBefore),
        confidenceAfter:
          item.confidenceAfter === undefined ? undefined : normalizeConfidence(item.confidenceAfter),
        confidenceDelta:
          item.confidenceDelta === undefined ? undefined : asNumber(item.confidenceDelta),
        userConfirmed: asBoolean(item.userConfirmed, outcome === "SUPPORTED"),
        interpretation: asString(item.interpretation) || undefined,
        nextHypothesisId: asString(item.nextHypothesisId) || undefined,
        createdAt: asString(item.createdAt, new Date().toISOString()),
        completedAt: asString(item.completedAt) || undefined,
      },
    ];
  });
}

function parseInvestigationStatus(value: unknown): InvestigationStatus {
  const raw = asString(value);
  const allowed: InvestigationStatus[] = [
    "RECEIVED",
    "GATHERING_CONTEXT",
    "CONTEXT_COMPLETE",
    "GENERATING_HYPOTHESES",
    "RESEARCHING",
    "ANALYZING_EVIDENCE",
    "VERIFICATION_PROPOSED",
    "AWAITING_VERIFICATION",
    "VERIFICATION_IN_PROGRESS",
    "VERIFICATION_COMPLETED",
    "ROOT_CAUSE_VERIFIED",
    "REPORT_READY",
    "FAILED",
  ];
  if (allowed.includes(raw as InvestigationStatus)) {
    return raw as InvestigationStatus;
  }
  if (raw === "idle" || raw === "understanding" || raw === "clarifying") {
    return "GATHERING_CONTEXT";
  }
  if (raw === "hypothesizing") {
    return "GENERATING_HYPOTHESES";
  }
  if (raw === "researching") {
    return "RESEARCHING";
  }
  if (raw === "analyzing") {
    return "ANALYZING_EVIDENCE";
  }
  if (raw === "verifying") {
    return "AWAITING_VERIFICATION";
  }
  if (raw === "completed") {
    return "REPORT_READY";
  }
  if (raw === "error") {
    return "FAILED";
  }
  return "GATHERING_CONTEXT";
}

export function parseInvestigateRequest(value: unknown): InvestigateRequestBody {
  if (!isRecord(value)) {
    throw new AppError("Invalid investigation request.", "INVALID_BODY", 400);
  }
  const currentState = isRecord(value.currentState) ? value.currentState : {};
  const metrics = isRecord(currentState.metrics) ? currentState.metrics : {};
  return {
    incident: requireIncident(value.incident),
    messages: sanitizeMessages(value.messages),
    hypotheses: sanitizeHypotheses(value.hypotheses),
    evidence: sanitizeEvidence(value.evidence),
    experiments: sanitizeExperiments(value.experiments),
    currentState: {
      id: asString(currentState.id, "ROOTLENS"),
      status: parseInvestigationStatus(currentState.status),
      currentStep: asString(currentState.currentStep, "Investigating"),
      researchQueries: asStringArray(currentState.researchQueries),
      metrics: {
        questionsAsked: asNumber(metrics.questionsAsked),
        hypothesesTested: asNumber(metrics.hypothesesTested),
        evidenceReviewed: asNumber(metrics.evidenceReviewed),
        verificationTests: asNumber(metrics.verificationTests),
        duration: asNumber(metrics.duration),
      },
      researchRoundCount: asNumber(currentState.researchRoundCount),
      analysisRoundCount: asNumber(currentState.analysisRoundCount),
    },
  };
}

export function parseResearchRequest(value: unknown): ResearchRequestBody {
  if (!isRecord(value)) {
    throw new AppError("Invalid research request.", "INVALID_BODY", 400);
  }
  const queries = parseResearchQueries(value.queries).slice(0, 8);
  if (queries.length === 0) {
    throw new AppError("Research queries are required.", "EMPTY_QUERIES", 400);
  }
  return {
    incident: requireIncident(value.incident),
    queries,
    hypotheses: sanitizeHypotheses(value.hypotheses),
  };
}

export function parseAnalyzeRequest(value: unknown): AnalyzeRequestBody {
  if (!isRecord(value)) {
    throw new AppError("Invalid analysis request.", "INVALID_BODY", 400);
  }
  return {
    incident: requireIncident(value.incident),
    messages: sanitizeMessages(value.messages),
    hypotheses: sanitizeHypotheses(value.hypotheses),
    evidence: sanitizeEvidence(value.evidence),
    experiments: sanitizeExperiments(value.experiments),
  };
}

export function parseVerifyRequest(value: unknown): VerifyRequestBody {
  if (!isRecord(value)) {
    throw new AppError("Invalid verification request.", "INVALID_BODY", 400);
  }
  const actualResult = asString(value.actualResult);
  if (!actualResult) {
    throw new AppError("Describe what you observed.", "EMPTY_RESULT", 400);
  }
  const experiments = sanitizeExperiments(
    value.experiment ? [value.experiment] : value.experiments,
  );
  const experiment = experiments[0];
  if (!experiment) {
    throw new AppError("Verification experiment is missing.", "EMPTY_EXPERIMENT", 400);
  }
  return {
    incident: requireIncident(value.incident),
    messages: sanitizeMessages(value.messages),
    hypotheses: sanitizeHypotheses(value.hypotheses),
    evidence: sanitizeEvidence(value.evidence),
    experiment,
    actualResult: actualResult.slice(0, 4000),
  };
}

export function extractJson(raw: string): unknown {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new AppError("The investigator returned an empty response.", "EMPTY_MODEL", 502);
  }
  try {
    return JSON.parse(trimmed);
  } catch {
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced?.[1]) {
      return JSON.parse(fenced[1]);
    }
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start >= 0 && end > start) {
      return JSON.parse(trimmed.slice(start, end + 1));
    }
    throw new AppError("The investigator returned an unreadable response.", "INVALID_JSON", 502);
  }
}
