/**
 * Turns an API error into a message the user can read.
 * NestJS sends errors as { statusCode, message, error }, where message can be
 * a string or a list of validation messages.
 */
export function getApiErrorMessage(error: unknown): string {
  if (error && typeof error === "object" && "status" in error) {
    const { status, data } = error as { status: unknown; data?: unknown };

    if (status === "FETCH_ERROR") {
      return "Cannot reach the server. Please check that the backend is running.";
    }

    if (status === 429) {
      return "Too many attempts. Please wait a minute and try again.";
    }

    const message = (data as { message?: unknown } | undefined)?.message;
    if (Array.isArray(message)) return message.join(" ");
    if (typeof message === "string") return message;
  }

  return "Something went wrong. Please try again.";
}