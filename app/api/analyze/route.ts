import { geminiProvider } from "@/lib/gemini/investigate";
import { computeGuidance } from "@/lib/gemini/prompts";
import { AppError, jsonError, jsonOk, logSafeError } from "@/lib/errors";
import { parseAnalyzeRequest } from "@/lib/validation";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = parseAnalyzeRequest(body);
    const result = await geminiProvider.analyze({
      ...parsed,
      guidance: computeGuidance({
        questionsAsked: parsed.messages.filter((message) => message.role === "user").length,
        hypothesisCount: parsed.hypotheses.length,
        evidenceCount: parsed.evidence.length,
        researchRoundCount: parsed.evidence.length > 0 ? 1 : 0,
        analysisRoundCount: 0,
        experimentCount: parsed.experiments?.length ?? 0,
        experimentConfirmed: parsed.experiments?.some((item) => item.outcome === "SUPPORTED") ?? false,
        leadingConfidence:
          [...parsed.hypotheses].sort((a, b) => b.confidence - a.confidence)[0]?.confidence ?? 0,
      }),
    });
    return jsonOk(result);
  } catch (error) {
    if (error instanceof AppError) {
      return jsonError(error.userMessage, error.status, error.code);
    }
    logSafeError("api.analyze", error);
    return jsonError("Investigation reasoning temporarily unavailable.", 502, "ANALYZE_FAILED");
  }
}
