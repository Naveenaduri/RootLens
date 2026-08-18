export type InvestigationStatus =
  | "RECEIVED"
  | "GATHERING_CONTEXT"
  | "CONTEXT_COMPLETE"
  | "GENERATING_HYPOTHESES"
  | "RESEARCHING"
  | "ANALYZING_EVIDENCE"
  | "VERIFICATION_PROPOSED"
  | "AWAITING_VERIFICATION"
  | "VERIFICATION_IN_PROGRESS"
  | "VERIFICATION_COMPLETED"
  | "ROOT_CAUSE_VERIFIED"
  | "REPORT_READY"
  | "FAILED";

export type HypothesisStatus =
  | "possible"
  | "investigating"
  | "supported"
  | "conflicted"
  | "rejected"
  | "verified";

export type EvidenceSourceType =
  | "documentation"
  | "github"
  | "stackoverflow"
  | "engineering_blog"
  | "article"
  | "other";

export type EvidenceRelationship = "supporting" | "conflicting" | "neutral" | "irrelevant";

export type TimelineEventStatus = "pending" | "active" | "complete";

export type MessageRole = "user" | "investigator";

export type MessageKind = "question" | "update" | "system";

export type ExperimentStatus = "proposed" | "running" | "completed" | "failed";

export type ExperimentRisk = "low" | "medium" | "high";

export type ExperimentOutcome = "SUPPORTED" | "REJECTED" | "INCONCLUSIVE";

export type ConfidenceStage = "initial" | "evidence" | "experiment";

export interface Message {
  id: string;
  role: MessageRole;
  content: string;
  userFacingReason?: string;
  kind?: MessageKind;
  createdAt: string;
}

export interface ConfidencePoint {
  value: number;
  stage: ConfidenceStage;
  label: string;
  at: string;
}

export interface Hypothesis {
  id: string;
  title: string;
  description: string;
  confidence: number;
  initialConfidence: number;
  previousConfidence?: number;
  status: HypothesisStatus;
  supportingEvidenceIds: string[];
  conflictingEvidenceIds: string[];
  neutralEvidenceIds: string[];
  confidenceHistory: ConfidencePoint[];
  reasoning?: string;
}

export interface Evidence {
  id: string;
  title: string;
  url: string;
  source: string;
  excerpt: string;
  relevance: number;
  sourceType: EvidenceSourceType;
  query: string;
  hypothesisId?: string;
  hypothesisIds: string[];
  evidenceRelationship?: EvidenceRelationship;
  relationshipReason?: string;
  suppressed?: boolean;
  weight?: number;
}

export interface ResearchQuery {
  query: string;
  hypothesisId: string;
}

export interface TimelineEvent {
  id: string;
  label: string;
  detail?: string;
  status: TimelineEventStatus;
  at: string;
}

export interface VerificationExperiment {
  id: string;
  title: string;
  description: string;
  hypothesisId: string;
  expectedResult: string;
  actualResult?: string;
  status: ExperimentStatus;
  outcome?: ExperimentOutcome;
  risk: ExperimentRisk;
  rollback?: string;
  confidenceBefore: number;
  confidenceAfter?: number;
  confidenceDelta?: number;
  userConfirmed: boolean;
  interpretation?: string;
  nextHypothesisId?: string;
  createdAt: string;
  completedAt?: string;
}

export interface EvidenceSynthesis {
  sources: number;
  supporting: number;
  conflicting: number;
  neutral: number;
  irrelevant: number;
  strongSupportFor?: string;
  note?: string;
  inconclusive?: boolean;
}

export interface RootCause {
  title: string;
  confidence: number;
  whatHappened: string;
  whyBelieved: string[];
  recommendedFix: string;
  nextSteps: string[];
  prevention?: string[];
  hypothesisId?: string;
  trigger?: string;
  impact?: string;
  verificationSummary?: string;
  userFacts?: string[];
  externalEvidence?: string[];
  inference?: string[];
}

export interface InvestigationMetrics {
  questionsAsked: number;
  hypothesesTested: number;
  evidenceReviewed: number;
  verificationTests: number;
  duration: number;
}

export interface InvestigationState {
  id: string;
  incident: string;
  status: InvestigationStatus;
  currentStep: string;
  messages: Message[];
  hypotheses: Hypothesis[];
  evidence: Evidence[];
  researchQueries: string[];
  researchPlan: ResearchQuery[];
  experiments: VerificationExperiment[];
  evidenceSynthesis: EvidenceSynthesis | null;
  timeline: TimelineEvent[];
  rootCause: RootCause | null;
  startedAt: string;
  completedAt: string | null;
  metrics: InvestigationMetrics;
  error?: string | null;
  researchMode?: "exa" | "mock" | null;
  researchRoundCount?: number;
  analysisRoundCount?: number;
  awaitingUser?: boolean;
}

export type GeminiActionType =
  | "ASK_CLARIFICATION"
  | "GENERATE_HYPOTHESES"
  | "REQUEST_RESEARCH"
  | "ANALYZE_EVIDENCE"
  | "PROPOSE_VERIFICATION"
  | "VERIFY_ROOT_CAUSE"
  | "COMPLETE";

export interface ClarificationAction {
  action: "ASK_CLARIFICATION";
  message: string;
  userFacingReason: string;
}

export interface GenerateHypothesesAction {
  action: "GENERATE_HYPOTHESES";
  message?: string;
  userFacingReason?: string;
  hypotheses: Array<{
    id: string;
    title: string;
    description: string;
    confidence: number;
  }>;
}

export interface RequestResearchAction {
  action: "REQUEST_RESEARCH";
  message?: string;
  userFacingReason?: string;
  queries: ResearchQuery[];
}

export interface ProposeVerificationAction {
  action: "PROPOSE_VERIFICATION";
  message?: string;
  userFacingReason?: string;
  experiment: {
    title: string;
    description: string;
    hypothesisId: string;
    expectedResult: string;
    risk: ExperimentRisk;
    rollback?: string;
  };
}

export interface AnalyzeEvidenceAction {
  action: "ANALYZE_EVIDENCE";
  message?: string;
  userFacingReason?: string;
  hypotheses: Array<{
    id: string;
    title?: string;
    description?: string;
    confidence: number;
    supportingEvidenceIds: string[];
    conflictingEvidenceIds: string[];
    status: HypothesisStatus;
  }>;
  evidenceAssessments?: EvidenceAssessment[];
  evidenceSufficient?: boolean;
  nextAction?: AnalyzeNextAction;
  queries?: ResearchQuery[];
  experiment?: ProposeVerificationAction["experiment"];
  synthesis?: EvidenceSynthesis;
}

export interface VerifyRootCauseAction {
  action: "VERIFY_ROOT_CAUSE";
  message?: string;
  userFacingReason?: string;
  rootCause: RootCause;
}

export interface CompleteAction {
  action: "COMPLETE";
  message?: string;
}

export type GeminiAction =
  | ClarificationAction
  | GenerateHypothesesAction
  | RequestResearchAction
  | ProposeVerificationAction
  | AnalyzeEvidenceAction
  | VerifyRootCauseAction
  | CompleteAction;

export type AnalyzeNextAction =
  | "ASK_CLARIFICATION"
  | "REQUEST_RESEARCH"
  | "PROPOSE_VERIFICATION"
  | "VERIFY_ROOT_CAUSE";

export interface EvidenceAssessment {
  id: string;
  hypothesisId?: string;
  evidenceRelationship: EvidenceRelationship;
  relationshipReason: string;
  relevance: number;
  relevant: boolean;
}

export interface AnalyzeResult {
  hypotheses: Hypothesis[];
  evidence: Evidence[];
  evidenceSufficient: boolean;
  nextAction: AnalyzeNextAction;
  message?: string;
  userFacingReason?: string;
  queries?: ResearchQuery[];
  rootCause?: RootCause;
  experiment?: ProposeVerificationAction["experiment"];
  synthesis?: EvidenceSynthesis;
}

export interface ExperimentAnalysisResult {
  outcome: ExperimentOutcome;
  confidenceBefore: number;
  confidenceAfter: number;
  confidenceDelta: number;
  interpretation: string;
  nextAction: AnalyzeNextAction;
  nextHypothesisId?: string;
  rootCause?: RootCause;
  hypotheses?: Hypothesis[];
}

export type ProviderConnection =
  | "connected"
  | "mock"
  | "unavailable"
  | "missing";

export interface ProviderStatus {
  gemini: ProviderConnection;
  exa: ProviderConnection;
}

export interface AppProviders {
  geminiConfigured: boolean;
  exaConfigured: boolean;
}

export interface InvestigateRequestBody {
  incident: string;
  messages: Message[];
  hypotheses: Hypothesis[];
  evidence: Evidence[];
  experiments: VerificationExperiment[];
  currentState: {
    id: string;
    status: InvestigationStatus;
    currentStep: string;
    researchQueries: string[];
    metrics: InvestigationMetrics;
    researchRoundCount?: number;
    analysisRoundCount?: number;
  };
  guidance?: InvestigationGuidance;
}

export interface InvestigationGuidance {
  preferredAction?: GeminiActionType;
  questionsAsked: number;
  hypothesisCount: number;
  evidenceCount: number;
  researchRoundCount: number;
  analysisRoundCount: number;
  experimentCount: number;
  experimentConfirmed: boolean;
  lastOutcome?: ExperimentOutcome | null;
  leadingConfidence: number;
  note: string;
}

export interface ResearchRequestBody {
  incident: string;
  queries: ResearchQuery[];
  hypotheses: Hypothesis[];
}

export interface ResearchResponseBody {
  evidence: Evidence[];
  mode: "exa" | "mock";
  error?: string;
}

export interface AnalyzeRequestBody {
  incident: string;
  messages: Message[];
  hypotheses: Hypothesis[];
  evidence: Evidence[];
  experiments?: VerificationExperiment[];
  guidance?: InvestigationGuidance;
}

export interface VerifyRequestBody {
  incident: string;
  messages: Message[];
  hypotheses: Hypothesis[];
  evidence: Evidence[];
  experiment: VerificationExperiment;
  actualResult: string;
}
