import type { AttemptStatus } from "../../shared/schemas/attempt.ts";
import { percentage } from "../../shared/scoring.ts";
import { formatDateTime, formatPercent, formatPoints } from "../lib/format.ts";
import { AttemptBadge } from "./attempt-badge.tsx";
import { Table, TableCell } from "./ui/table.tsx";
import { AppLink } from "./ui/app-link.tsx";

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
        { label: "Tarih" },
        ...(hideStudent ? [] : [{ label: "Öğrenci" }]),
        { label: "Sınav" },
        { label: "Görevli" },
        { label: "Durum" },
        { label: "Puan", numeric: true },
      ]}
    >
      {attempts.map((attempt) => (
        <tr key={attempt.id}>
          <TableCell className="whitespace-nowrap tabular-nums">{formatDateTime(attempt.startedAt)}</TableCell>
          {!hideStudent && (
            <TableCell>
              <AppLink
                to="/students/$studentId"
                params={{ studentId: attempt.studentId }}
              >
                {attempt.studentName}
              </AppLink>{" "}
              · {attempt.className}
            </TableCell>
          )}
          <TableCell>
            <AppLink to="/results/$attemptId" params={{ attemptId: attempt.id }}>
              {attempt.examTitle}
              {!hideStudent && (
                <span className="sr-only">, {attempt.studentName}</span>
              )}
            </AppLink>
          </TableCell>
          <TableCell>{attempt.examinerName}</TableCell>
          <TableCell className="whitespace-nowrap">
            <AttemptBadge status={attempt.status} />
          </TableCell>
          <TableCell numeric>
            {attempt.points === null
              ? "–"
              : `${formatPoints(attempt.points)} / ${formatPoints(attempt.maxPoints)} (${formatPercent(percentage(attempt.points, attempt.maxPoints))})`}
          </TableCell>
        </tr>
      ))}
    </Table>
  );
}
