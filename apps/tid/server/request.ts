import type { Context } from "hono";
import { ZodError, type ZodType, type z } from "zod";

import { ApiError, describeZodError } from "./errors.ts";

/**
 * Request plumbing shared by every write route, so a new endpoint cannot invent
 * its own way of saying "that body was not JSON" or "that body did not validate".
 */

export async function readJson(context: Context): Promise<unknown> {
  try {
    return await context.req.json();
  } catch {
    throw new ApiError(400, "The request body must be valid JSON.");
  }
}

export async function readPayload<S extends ZodType>(
  context: Context,
  schema: S,
): Promise<z.output<S>> {
  const parsed = schema.safeParse(await readJson(context));

  if (!parsed.success) {
    throw new ApiError(400, describeZodError(parsed.error), { issues: parsed.error.issues });
  }

  return parsed.data;
}
