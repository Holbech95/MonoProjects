import { ZodError } from "zod";

export type ApiStatus = 400 | 403 | 404 | 409;

/** An error whose message is safe and useful to show in the UI. */
export class ApiError extends Error {
  readonly details: Record<string, unknown>;

  constructor(
    readonly status: ApiStatus,
    message: string,
    details: Record<string, unknown> = {},
  ) {
    super(message);
    this.name = "ApiError";
    this.details = details;
  }
}

/** `path.to.field: message; …` — readable in a toast or a curl response. */
export function describeZodError(error: ZodError): string {
  return error.issues
    .map((issue) => {
      const path = issue.path.length > 0 ? issue.path.join(".") : "body";
      return `${path}: ${issue.message}`;
    })
    .join("; ");
}
