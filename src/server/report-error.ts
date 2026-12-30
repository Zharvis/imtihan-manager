import { env } from "./env.js";

const REPEAT_AFTER = 5 * 60_000;
const lastSent = new Map<string, number>();

/**
 * Logs an unexpected error, and sends a notice to ERROR_WEBHOOK_URL if it's set.
 * The notice leaves the message out: a failed query's holds names and scores.
 */
export function reportError(error: unknown, where: string) {
  console.error(`Error in ${where}:`, error);
  if (!env.ERROR_WEBHOOK_URL) return;

  // IDs in paths would make every notice look new.
  const place = where.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/gi, ":id");
  const text = `Imtihan Manager: ${errorName(error)} in ${place}`;
  const now = Date.now();
  if (now - (lastSent.get(text) ?? -Infinity) < REPEAT_AFTER) return;
  if (lastSent.size >= 1000) lastSent.clear();
  lastSent.set(text, now);

  // Slack reads `text`, Discord `content`.
  fetch(env.ERROR_WEBHOOK_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ text, content: text }),
    signal: AbortSignal.timeout(5000),
  }).then(
    (res) => {
      if (!res.ok) console.error(`Error webhook answered ${res.status}`);
    },
    () => console.error("Error webhook could not be reached"),
  );
}

function errorName(error: unknown): string {
  if (!(error instanceof Error)) return "Unknown error";
  if (error.cause instanceof Error) return errorName(error.cause);
  return "code" in error && typeof error.code === "string"
    ? `${error.name} ${error.code}`
    : error.name;
}
