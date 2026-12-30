import { DetailedError, hc } from "hono/client";
import type { AppType } from "../../server/app.ts";
import { apiErrorMessage } from "./messages.ts";

export const api = hc<AppType>("/api");

/** The code the API sent with an error that `request` rejected with. */
export const errorCode = (error: unknown): unknown =>
  error instanceof Error && error.cause instanceof DetailedError
    ? error.cause.detail?.data?.error
    : undefined;

/** Awaits parseResponse, and rejects with a message to show. */
export async function request<T>(response: Promise<T>): Promise<T> {
  try {
    return await response;
  } catch (error) {
    if (error instanceof DetailedError) {
      throw new Error(
        apiErrorMessage(
          error.statusCode,
          error.detail?.data?.error,
          error.detail?.data?.detail,
        ),
        { cause: error },
      );
    }
    throw new Error("Sunucuya ulaşılamadı. Bağlantınızı kontrol edin.", {
      cause: error,
    });
  }
}
