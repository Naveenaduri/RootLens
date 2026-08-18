import { GoogleGenAI } from "@google/genai";
import { AppError } from "@/lib/errors";

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

export function getGeminiModel(): string {
  return process.env.GEMINI_MODEL?.trim() || "gemini-3-flash-preview";
}

export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new AppError(
      "Gemini is not connected. Add GEMINI_API_KEY to .env.local and restart the server.",
      "GEMINI_MISSING",
      503,
    );
  }
  return new GoogleGenAI({ apiKey });
}
