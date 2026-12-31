import { useQueryClient } from "@tanstack/react-query";
import { parseResponse } from "hono/client";
import type { AttemptStatus } from "../../shared/schemas/attempt.ts";
import { percentage } from "../../shared/scoring.ts";
import { api, request } from "../lib/api.ts";
import { formatDateTime, formatPercent, formatPoints } from "../lib/format.ts";
import { useOrganization, useOrgMutation } from "../lib/organization.ts";
import { attemptKey } from "../lib/queries.ts";
import { AttemptBadge } from "./attempt-badge.tsx";
import { ConfirmButton } from "./confirm-button.tsx";
import { ErrorMessage } from "./error-message.tsx";
import { RowActions } from "./ui/list.tsx";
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

/** Admins can also delete the attempts that are over. */
export function AttemptTable({
  attempts,
  hideStudent,
}: {
  attempts: AttemptRow[];
  hideStudent?: boolean;
}) {
  const queryClient = useQueryClient();
  const { id: organizationId, isAdmin } = useOrganization();
  const remove = useOrgMutation(async (id: string) => {
    await request(
      parseResponse(api.attempts[":id"].$delete({ param: { id } })),
    );
    // A refresh that fails would leave the deleted result readable.
    queryClient.removeQueries({ queryKey: attemptKey(organizationId, id) });
  });
  return (
    <>
      <ErrorMessage error={remove.error} />
      <Table
        label="Sınavlar"
        columns={[
          { label: "Tarih" },
          ...(hideStudent ? [] : [{ label: "Öğrenci" }]),
          { label: "Sınav" },
          { label: "Görevli" },
          { label: "Durum" },
          { label: "Puan", numeric: true },
          ...(isAdmin ? [{ label: "İşlem", numeric: true }] : []),
        ]}
      >
        {attempts.map((attempt) => (
          <tr key={attempt.id}>
            <TableCell className="whitespace-nowrap tabular-nums">{formatDateTime(attempt.startedAt)}</TableCell>
            {!hideStudent && (
              <TableCell>
                <AppLink
                  variant="table"
                  to="/students/$studentId"
                  params={{ studentId: attempt.studentId }}
                >
                  <bdi>{attempt.studentName}</bdi>
                </AppLink>{" "}
                · <bdi>{attempt.className}</bdi>
              </TableCell>
            )}
            <TableCell>
              <AppLink
                variant="table"
                to="/results/$attemptId"
                params={{ attemptId: attempt.id }}
              >
                <bdi>{attempt.examTitle}</bdi>
                {!hideStudent && (
                  <span className="sr-only">, {attempt.studentName}</span>
                )}
              </AppLink>
            </TableCell>
            <TableCell>
              <bdi>{attempt.examinerName}</bdi>
            </TableCell>
            <TableCell className="whitespace-nowrap">
              <AttemptBadge status={attempt.status} />
            </TableCell>
            <TableCell numeric>
              {attempt.points === null
                ? "–"
                : `${formatPoints(attempt.points)} / ${formatPoints(attempt.maxPoints)} (${formatPercent(percentage(attempt.points, attempt.maxPoints))})`}
            </TableCell>
            {isAdmin && (
              <TableCell actions>
                {attempt.status !== "in_progress" && (
                  <RowActions>
                    <ConfirmButton
                      variant="quiet"
                      title="Sonuç silinsin mi?"
                      description={`${attempt.studentName} adlı öğrencinin ${formatDateTime(attempt.startedAt)} tarihli “${attempt.examTitle}” sınavı, puanları ve notlarıyla birlikte kalıcı olarak silinir. Bu işlem geri alınamaz.`}
                      confirmLabel="Evet, sil"
                      disabled={remove.isPending}
                      onConfirm={() => remove.mutate(attempt.id)}
                    >
                      Sil
                      <span className="sr-only">
                        {" "}
                        {attempt.studentName}, {attempt.examTitle},{" "}
                        {formatDateTime(attempt.startedAt)}
                      </span>
                    </ConfirmButton>
                  </RowActions>
                )}
              </TableCell>
            )}
          </tr>
        ))}
      </Table>
    </>
  );
}
