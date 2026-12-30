import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { parseResponse } from "hono/client";
import { fillNumber } from "../../../shared/number-question.ts";
import { AttemptTable } from "../../components/attempt-table.tsx";
import { ConfirmButton } from "../../components/confirm-button.tsx";
import { ErrorMessage } from "../../components/error-message.tsx";
import { Muted, PageHeader, SectionTitle } from "../../components/page.tsx";
import { SetTitle } from "../../components/set-title.tsx";
import { Table, TableCell } from "../../components/ui/table.tsx";
import { Badge } from "../../components/ui/status.tsx";
import { api, request } from "../../lib/api.ts";
import { formatPercent, formatPoints } from "../../lib/format.ts";
import { useOrganization, useOrgMutation } from "../../lib/organization.ts";
import { studentQuery } from "../../lib/queries.ts";

export const Route = createFileRoute("/_authed/students/$studentId")({
  component: Student,
});

function Student() {
  const { studentId } = Route.useParams();
  const organization = useOrganization();
  const navigate = Route.useNavigate();
  const { data: student, error } = useQuery(
    studentQuery(organization.id, studentId),
  );
  const erase = useOrgMutation(async () => {
    await request(
      parseResponse(
        api.students[":id"].erase.$post({ param: { id: studentId } }),
      ),
    );
    // Before the refresh, which would look for the student again.
    await navigate({ to: "/classes" });
  });
  if (!student) {
    return error ? <ErrorMessage error={error} /> : <p>Yükleniyor…</p>;
  }

  return (
    <div className="flex flex-col gap-8">
      <PageHeader title={`${student.firstName} ${student.lastName}`}>
        <Muted>
          <bdi>{student.className}</bdi>
          {student.studentNumber && ` · ${student.studentNumber}`}
        </Muted>
        {student.archivedAt && <Badge>Arşivde</Badge>}
        {organization.isAdmin && (
          <ConfirmButton
            title="Öğrenci ve sonuçları silinsin mi?"
            description={`${student.firstName} ${student.lastName}, bütün sınavları, puanları ve notlarıyla birlikte kalıcı olarak silinir. Bu işlem geri alınamaz.`}
            confirmLabel="Evet, hepsini sil"
            disabled={erase.isPending}
            onConfirm={() => erase.mutate()}
          >
            Tüm verilerini sil
          </ConfirmButton>
        )}
      </PageHeader>
      <ErrorMessage error={erase.error} />
      {!organization.isAdmin && (
        <Muted>Yalnızca sizin yaptığınız sınavlar gösterilir.</Muted>
      )}
      <section className="flex flex-col gap-3">
        <SectionTitle>Sınavlar</SectionTitle>
        {student.attempts.length > 0 ? (
          <AttemptTable attempts={student.attempts} hideStudent />
        ) : (
          <Muted>Henüz sınav yok.</Muted>
        )}
      </section>
      <section className="flex flex-col gap-3">
        <SectionTitle>Gördüğü sorular</SectionTitle>
        {student.questions.length > 0 ? (
          <Table
            label="Gördüğü sorular"
            columns={[
              { label: "Soru" },
              { label: "Görülme", numeric: true },
              { label: "Ortalama", numeric: true },
              { label: "Son puan", numeric: true },
            ]}
          >
            {student.questions.map((question) => (
              <tr key={question.questionId}>
                <TableCell dir="auto" className="min-w-48 wrap-anywhere">
                  {fillNumber(question.text, question)}
                  <SetTitle
                    draw={{
                      ...question,
                      questionText: question.text,
                    }}
                  />
                </TableCell>
                <TableCell numeric>{question.timesSeen}</TableCell>
                <TableCell numeric>
                  {question.averagePercent === null
                    ? "–"
                    : formatPercent(question.averagePercent)}
                </TableCell>
                <TableCell numeric>
                  {question.lastPoints === null ||
                  question.lastMaxPoints === null
                    ? "–"
                    : `${formatPoints(question.lastPoints)} / ${formatPoints(question.lastMaxPoints)}`}
                </TableCell>
              </tr>
            ))}
          </Table>
        ) : (
          <Muted>Henüz soru görmedi.</Muted>
        )}
      </section>
    </div>
  );
}
