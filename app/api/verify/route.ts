import { geminiProvider } from "@/lib/gemini/investigate";
import { AppError, jsonError, jsonOk, logSafeError } from "@/lib/errors";
import { parseVerifyRequest } from "@/lib/validation";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = parseVerifyRequest(body);
    const result = await geminiProvider.analyzeExperiment(parsed);
    return jsonOk(result);
  } catch (error) {
    if (error instanceof AppError) {
      return jsonError(error.userMessage, error.status, error.code);
    }
    logSafeError("api.verify", error);
    return jsonError("Could not interpret the verification result.", 502, "VERIFY_FAILED");
  }
}
