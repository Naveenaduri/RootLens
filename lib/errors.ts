export class AppError extends Error {
  readonly status: number;
  readonly code: string;
  readonly userMessage: string;

  constructor(userMessage: string, code: string, status = 400) {
    super(userMessage);
    this.name = "AppError";
    this.userMessage = userMessage;
    this.code = code;
    this.status = status;
  }
}

export function toUserMessage(error: unknown, fallback: string): string {
  if (error instanceof AppError) {
    return error.userMessage;
  }
  return fallback;
}

export function logSafeError(scope: string, error: unknown): void {
  const message =
    error instanceof Error ? error.message.slice(0, 300) : "unknown error";
  console.error(`[${scope}] ${message}`);
}

export function jsonError(message: string, status = 400, code = "ERROR"): Response {
  return Response.json({ error: message, code }, { status });
}

export function jsonOk<T>(data: T, status = 200): Response {
  return Response.json(data, { status });
}
