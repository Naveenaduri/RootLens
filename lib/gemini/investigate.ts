import { AppError, logSafeError } from "@/lib/errors";
import { getGeminiClient, getGeminiModel } from "@/lib/gemini/client";
import type { GenerateContentConfig } from "@google/genai";
import { ThinkingLevel } from "@google/genai";
import {
  ANALYZE_RESPONSE_SCHEMA,
  EXPERIMENT_RESPONSE_SCHEMA,
  INVESTIGATE_RESPONSE_SCHEMA,
  SYSTEM_PROMPT,
  buildAnalyzePrompt,
  buildExperimentPrompt,
  buildInvestigatePrompt,
  computeGuidance,
} from "@/lib/gemini/prompts";
import {
  parseAnalyzeResult,
  parseExperimentAnalysis,
  parseGeminiAction,
} from "@/lib/gemini/types";
import type {
  AnalyzeRequestBody,
  AnalyzeResult,
  ExperimentAnalysisResult,
  GeminiAction,
  InvestigateRequestBody,
  VerifyRequestBody,
} from "@/types/investigation";

export interface GeminiProvider {
  investigate(input: InvestigateRequestBody): Promise<GeminiAction>;
  analyze(input: AnalyzeRequestBody): Promise<AnalyzeResult>;
  analyzeExperiment(input: VerifyRequestBody): Promise<ExperimentAnalysisResult>;
}

const TIMEOUT_MS = 45_000;

function thinkingConfigFor(model: string): GenerateContentConfig["thinkingConfig"] {
  if (model.includes("gemini-3")) {
    return { thinkingLevel: ThinkingLevel.LOW };
  }
  if (model.includes("gemini-2.5")) {
    return { thinkingBudget: 1024 };
  }
  return undefined;
}

function mapGeminiError(error: unknown): AppError {
  if (error instanceof AppError) {
    return error;
  }
  logSafeError("gemini", error);
  const message = error instanceof Error ? error.message.toLowerCase() : "";
  if (message.includes("abort") || message.includes("timeout")) {
    return new AppError(
      "Investigation reasoning temporarily unavailable.",
      "GEMINI_TIMEOUT",
      504,
    );
  }
  if (message.includes("api key") || message.includes("permission") || message.includes("401")) {
    return new AppError(
      "Gemini is not connected. Check GEMINI_API_KEY and restart the server.",
      "GEMINI_AUTH",
      503,
    );
  }
  return new AppError(
    "Investigation reasoning temporarily unavailable.",
    "GEMINI_FAILED",
    502,
  );
}

async function generateJson(prompt: string, schema: unknown): Promise<string> {
  const client = getGeminiClient();
  const model = getGeminiModel();

  const run = async (includeThinking: boolean) => {
    const response = await client.models.generateContent({
      model,
      contents: prompt,
      config: {
        abortSignal: AbortSignal.timeout(TIMEOUT_MS),
        systemInstruction: SYSTEM_PROMPT,
        temperature: 0.3,
        responseMimeType: "application/json",
        responseJsonSchema: schema,
        ...(includeThinking && thinkingConfigFor(model)
          ? { thinkingConfig: thinkingConfigFor(model) }
          : {}),
      },
    });
    const text = response.text?.trim();
    if (!text) {
      throw new AppError(
        "The investigator returned an empty response. Retry the last step.",
        "EMPTY_MODEL",
        502,
      );
    }
    return text;
  };

  try {
    return await run(true);
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
    try {
      return await run(false);
    } catch (retryError) {
      throw mapGeminiError(retryError);
    }
  }
}

function evidenceSummary(input: { evidence: AnalyzeRequestBody["evidence"] }) {
  return input.evidence.map((item) => ({
    id: item.id,
    title: item.title,
    source: item.source,
    excerpt: item.excerpt,
    relevance: item.relevance,
    sourceType: item.sourceType,
    query: item.query,
    hypothesisId: item.hypothesisId,
    hypothesisIds: item.hypothesisIds,
    evidenceRelationship: item.evidenceRelationship,
  }));
}

export class GeminiInvestigationProvider implements GeminiProvider {
  async investigate(input: InvestigateRequestBody): Promise<GeminiAction> {
    const lead = [...input.hypotheses].sort((a, b) => b.confidence - a.confidence)[0];
    const guidance =
      input.guidance ??
      computeGuidance({
        questionsAsked: input.currentState.metrics.questionsAsked,
        hypothesisCount: input.hypotheses.length,
        evidenceCount: input.evidence.length,
        researchRoundCount: input.currentState.researchRoundCount ?? 0,
        analysisRoundCount: input.currentState.analysisRoundCount ?? 0,
        experimentCount: input.experiments.length,
        experimentConfirmed: input.experiments.some((item) => item.outcome === "SUPPORTED"),
        leadingConfidence: lead?.confidence ?? 0,
      });

    const prompt = buildInvestigatePrompt({
      incident: input.incident,
      messages: input.messages.map((message) => ({
        role: message.role,
        content: message.content,
      })),
      hypotheses: input.hypotheses,
      evidence: evidenceSummary(input),
      experiments: input.experiments,
      guidance,
    });

    const raw = await generateJson(prompt, INVESTIGATE_RESPONSE_SCHEMA);
    try {
      return parseGeminiAction(raw);
    } catch (error) {
      logSafeError("gemini.parse", error);
      throw new AppError(
        "Investigation reasoning temporarily unavailable.",
        "INVALID_ACTION",
        502,
      );
    }
  }

  async analyze(input: AnalyzeRequestBody): Promise<AnalyzeResult> {
    const lead = [...input.hypotheses].sort((a, b) => b.confidence - a.confidence)[0];
    const guidance =
      input.guidance ??
      computeGuidance({
        questionsAsked: input.messages.filter((message) => message.role === "user").length,
        hypothesisCount: input.hypotheses.length,
        evidenceCount: input.evidence.length,
        researchRoundCount: input.evidence.length > 0 ? 1 : 0,
        analysisRoundCount: 0,
        experimentCount: input.experiments?.length ?? 0,
        experimentConfirmed: input.experiments?.some((item) => item.outcome === "SUPPORTED") ?? false,
        leadingConfidence: lead?.confidence ?? 0,
      });

    const prompt = buildAnalyzePrompt({
      incident: input.incident,
      messages: input.messages.map((message) => ({
        role: message.role,
        content: message.content,
      })),
      hypotheses: input.hypotheses,
      evidence: evidenceSummary(input),
      guidance,
    });

    const raw = await generateJson(prompt, ANALYZE_RESPONSE_SCHEMA);
    try {
      return parseAnalyzeResult(raw, input.hypotheses, input.evidence);
    } catch (error) {
      logSafeError("gemini.analyze", error);
      throw new AppError(
        "Investigation reasoning temporarily unavailable.",
        "INVALID_ANALYSIS",
        502,
      );
    }
  }

  async analyzeExperiment(input: VerifyRequestBody): Promise<ExperimentAnalysisResult> {
    const hypothesis =
      input.hypotheses.find((item) => item.id === input.experiment.hypothesisId) ??
      input.hypotheses[0];
    const related = input.evidence.filter((item) => {
      const ids = item.hypothesisIds?.length
        ? item.hypothesisIds
        : item.hypothesisId
          ? [item.hypothesisId]
          : [];
      return ids.length === 0 || (hypothesis ? ids.includes(hypothesis.id) : true);
    });
    const remainingHypotheses = input.hypotheses.filter(
      (item) => item.id !== hypothesis?.id && item.status !== "rejected" && item.status !== "verified",
    );
    const prompt = buildExperimentPrompt({
      incident: input.incident,
      messages: input.messages.map((message) => ({
        role: message.role,
        content: message.content,
      })),
      hypothesis,
      evidence: related.map((item) => ({
        id: item.id,
        title: item.title,
        excerpt: item.excerpt,
        evidenceRelationship: item.evidenceRelationship,
        relationshipReason: item.relationshipReason,
      })),
      experiment: {
        title: input.experiment.title,
        description: input.experiment.description,
        hypothesisId: input.experiment.hypothesisId,
        expectedResult: input.experiment.expectedResult,
        observedResult: input.actualResult,
        risk: input.experiment.risk,
      },
      actualResult: input.actualResult,
      remainingHypotheses,
    });

    const raw = await generateJson(prompt, EXPERIMENT_RESPONSE_SCHEMA);
    try {
      return parseExperimentAnalysis(raw, input.experiment.confidenceBefore);
    } catch (error) {
      logSafeError("gemini.experiment", error);
      throw new AppError(
        "Investigation reasoning temporarily unavailable.",
        "INVALID_EXPERIMENT_ANALYSIS",
        502,
      );
    }
  }
}

export const geminiProvider = new GeminiInvestigationProvider();
