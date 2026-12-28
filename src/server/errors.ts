import type { ContentfulStatusCode } from "hono/utils/http-status";
import type { ErrorCode } from "../shared/errors.js";

/** Thrown by routes, also inside a transaction to roll it back. */
export class ApiError extends Error {
  readonly status: ContentfulStatusCode;
  readonly code: ErrorCode;

  constructor(status: ContentfulStatusCode, code: ErrorCode) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

// Another tenant's row gets the same 404 as one that doesn't exist.
export const notFound = () => new ApiError(404, "not_found");

const FOREIGN_KEY_VIOLATION = "23503";

export function isForeignKeyViolation(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  if ("code" in error && error.code === FOREIGN_KEY_VIOLATION) return true;
  return isForeignKeyViolation(error.cause);
}

/** Runs a delete, and answers 409 when other rows still reference the row. */
export async function deleteUnused<T>(run: () => Promise<T>) {
  try {
    return await run();
  } catch (error) {
    if (isForeignKeyViolation(error)) throw new ApiError(409, "in_use");
    throw error;
  }
}
