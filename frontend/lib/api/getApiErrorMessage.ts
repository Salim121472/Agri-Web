/**
 * Turns an RTK Query error into one readable sentence for the screen.
 * NestJS sends errors as { message: "..." } or, for form validation, { message: ["...", "..."] }.
 */
export function getApiErrorMessage(error: unknown) {
  if (error && typeof error === "object" && "status" in error) {
    if (error.status === "FETCH_ERROR") {
      return "Cannot reach the server. Please check that the API is running.";
    }
    if (error.status === 429) {
      return "Too many attempts. Please wait a minute and try again.";
    }

    const data = "data" in error ? error.data : null;
    if (data && typeof data === "object" && "message" in data) {
      const message = data.message;
      if (Array.isArray(message)) return message.join(" ");
      if (typeof message === "string") return message;
    }
  }

  return "Something went wrong. Please try again.";
}