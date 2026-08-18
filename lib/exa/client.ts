import Exa from "exa-js";
import { AppError } from "@/lib/errors";

export function isExaConfigured(): boolean {
  return Boolean(process.env.EXA_API_KEY?.trim());
}

export function getExaClient(): Exa {
  const apiKey = process.env.EXA_API_KEY?.trim();
  if (!apiKey) {
    throw new AppError(
      "Exa is not connected. Research is running in mock mode.",
      "EXA_MISSING",
      503,
    );
  }
  return new Exa(apiKey);
}
