import type { AttemptStatus } from "../../shared/schemas/attempt.ts";
import { ATTEMPT_STATUS_LABELS } from "../lib/labels.ts";
import { Badge, type Status } from "./ui/status.tsx";

const STATUS: Record<AttemptStatus, Status> = {
  in_progress: "info",
  finished: "success",
  cancelled: "neutral",
};

export function AttemptBadge({ status }: { status: AttemptStatus }) {
  return <Badge status={STATUS[status]}>{ATTEMPT_STATUS_LABELS[status]}</Badge>;
}
