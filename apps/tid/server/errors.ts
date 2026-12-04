import { ZodError } from "zod";

export type ApiStatus = 400 | 403 | 404 | 409;

/** An error whose message is safe and useful to show in the UI. */
export class ApiError extends Error {
  readonly status: ApiStatus;
  readonly details: Record<string, unknown>;

  // Plain field assignment rather than constructor parameter properties:
  // `node server/index.ts` strips types instead of compiling, and Node's
  // strip-only loader rejects that syntax.
  constructor(status: ApiStatus, message: string, details: Record<string, unknown> = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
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
