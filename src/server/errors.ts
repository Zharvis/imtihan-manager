import type { ContentfulStatusCode } from "hono/utils/http-status";
import type { ErrorCode } from "../shared/errors.js";

/** Thrown by routes, also inside a transaction to roll it back. */
export class ApiError extends Error {
  readonly status: ContentfulStatusCode;
  readonly code: ErrorCode;
  /** A name for the message to mention. */
  readonly detail?: string;

  constructor(status: ContentfulStatusCode, code: ErrorCode, detail?: string) {
    super(code);
    this.status = status;
    this.code = code;
    this.detail = detail;
  }
}

// Another tenant's row gets the same 404 as one that doesn't exist.
export const notFound = () => new ApiError(404, "not_found");

function hasPostgresCode(error: unknown, code: string): boolean {
  if (!(error instanceof Error)) return false;
  if ("code" in error && error.code === code) return true;
  return hasPostgresCode(error.cause, code);
}

export const isForeignKeyViolation = (error: unknown) =>
  hasPostgresCode(error, "23503");
export const isUniqueViolation = (error: unknown) =>
  hasPostgresCode(error, "23505");

/** Runs a delete, and answers 409 when other rows still reference the row. */
export async function deleteUnused<T>(run: () => Promise<T>) {
  try {
    return await run();
  } catch (error) {
    if (isForeignKeyViolation(error)) throw new ApiError(409, "in_use");
    throw error;
  }
}

/** Adds or renames a place. The unique indexes settle it when two requests add the same name at once. */
export async function withUniqueName<T>(run: () => Promise<T>) {
  try {
    return await run();
  } catch (error) {
    if (isUniqueViolation(error)) throw new ApiError(409, "place_name_taken");
    throw error;
  }
}
