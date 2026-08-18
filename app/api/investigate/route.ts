import { geminiProvider } from "@/lib/gemini/investigate";
import { AppError, jsonError, jsonOk, logSafeError } from "@/lib/errors";
import { parseInvestigateRequest } from "@/lib/validation";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = parseInvestigateRequest(body);
    const action = await geminiProvider.investigate(parsed);
    return jsonOk(action);
  } catch (error) {
    if (error instanceof AppError) {
      return jsonError(error.userMessage, error.status, error.code);
    }
    logSafeError("api.investigate", error);
    return jsonError("Investigation reasoning temporarily unavailable.", 502, "INVESTIGATE_FAILED");
  }
}
