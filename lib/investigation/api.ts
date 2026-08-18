import { AppError } from "@/lib/errors";
import type {
  AnalyzeRequestBody,
  AnalyzeResult,
  ExperimentAnalysisResult,
  GeminiAction,
  InvestigateRequestBody,
  ResearchRequestBody,
  ResearchResponseBody,
  VerifyRequestBody,
} from "@/types/investigation";

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const message =
      payload &&
      typeof payload === "object" &&
      "error" in payload &&
      typeof payload.error === "string"
        ? payload.error
        : "Request failed. Retry to continue.";
    throw new AppError(message, "API_ERROR", response.status);
  }

  return payload as T;
}

export function requestInvestigate(payload: InvestigateRequestBody): Promise<GeminiAction> {
  return postJson<GeminiAction>("/api/investigate", payload);
}

export function requestResearch(
  payload: ResearchRequestBody,
): Promise<ResearchResponseBody> {
  return postJson<ResearchResponseBody>("/api/research", payload);
}

export function requestAnalyze(payload: AnalyzeRequestBody): Promise<AnalyzeResult> {
  return postJson<AnalyzeResult>("/api/analyze", payload);
}

export function requestVerify(
  payload: VerifyRequestBody,
): Promise<ExperimentAnalysisResult> {
  return postJson<ExperimentAnalysisResult>("/api/verify", payload);
}
