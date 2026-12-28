import type { AttemptStatus } from "../../shared/schemas/attempt.ts";
import { percentage } from "../../shared/scoring.ts";
import { formatDateTime, formatPercent, formatPoints } from "../lib/format.ts";
import { ATTEMPT_STATUS_LABELS } from "../lib/labels.ts";
import { Table } from "./page.tsx";
import { AppLink } from "./app-link.tsx";

interface AttemptRow {
  id: string;
  status: AttemptStatus;
  startedAt: string;
  examTitle: string;
  studentId: string;
  studentName: string;
  className: string;
  examinerName: string;
  points: number | null;
  maxPoints: number;
}

export function AttemptTable({
  attempts,
  hideStudent,
}: {
  attempts: AttemptRow[];
  hideStudent?: boolean;
}) {
  return (
    <Table
      label="Sınavlar"
      columns={[
        "Tarih",
        ...(hideStudent ? [] : ["Öğrenci"]),
        "Sınav",
        "Görevli",
        "Durum",
        "Puan",
      ]}
    >
      {attempts.map((attempt) => (
        <tr key={attempt.id}>
          <td>{formatDateTime(attempt.startedAt)}</td>
          {!hideStudent && (
            <td>
              <AppLink
                to="/students/$studentId"
                params={{ studentId: attempt.studentId }}
              >
                {attempt.studentName}
              </AppLink>{" "}
              · {attempt.className}
            </td>
          )}
          <td>
            <AppLink to="/results/$attemptId" params={{ attemptId: attempt.id }}>
              {attempt.examTitle}
              {!hideStudent && (
                <span className="sr-only">, {attempt.studentName}</span>
              )}
            </AppLink>
          </td>
          <td>{attempt.examinerName}</td>
          <td>{ATTEMPT_STATUS_LABELS[attempt.status]}</td>
          <td className="whitespace-nowrap">
            {attempt.points === null
              ? "–"
              : `${formatPoints(attempt.points)} / ${formatPoints(attempt.maxPoints)} (${formatPercent(percentage(attempt.points, attempt.maxPoints))})`}
          </td>
        </tr>
      ))}
    </Table>
  );
}
