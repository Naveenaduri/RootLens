import { searchTechnicalEvidence } from "@/lib/exa/search";
import { AppError, jsonError, jsonOk, logSafeError } from "@/lib/errors";
import { parseResearchRequest } from "@/lib/validation";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = parseResearchRequest(body);
    const result = await searchTechnicalEvidence(parsed);
    return jsonOk({
      evidence: result.evidence,
      mode: result.mode,
    });
  } catch (error) {
    if (error instanceof AppError) {
      return jsonError(error.userMessage, error.status, error.code);
    }
    logSafeError("api.research", error);
    return jsonError("Technical research failed. Retry to search again.", 502, "RESEARCH_FAILED");
  }
}
