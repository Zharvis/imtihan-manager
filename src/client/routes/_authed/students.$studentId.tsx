import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { AttemptTable } from "../../components/attempt-table.tsx";
import { ErrorMessage } from "../../components/error-message.tsx";
import { Muted, PageHeader, SectionTitle } from "../../components/page.tsx";
import { Table, TableCell } from "../../components/ui/table.tsx";
import { formatPoints } from "../../lib/format.ts";
import { useOrganization } from "../../lib/organization.ts";
import { studentQuery } from "../../lib/queries.ts";

export const Route = createFileRoute("/_authed/students/$studentId")({
  component: Student,
});

function Student() {
  const { studentId } = Route.useParams();
  const organization = useOrganization();
  const { data: student, error } = useQuery(
    studentQuery(organization.id, studentId),
  );
  if (!student) {
    return error ? <ErrorMessage error={error} /> : <p>Yükleniyor…</p>;
  }

  return (
    <div className="flex flex-col gap-8">
      <PageHeader title={`${student.firstName} ${student.lastName}`}>
        <Muted>
          {[student.className, student.studentNumber]
            .filter(Boolean)
            .join(" · ")}
        </Muted>
      </PageHeader>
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
              { label: "Ortalama puan", numeric: true },
              { label: "Son puan", numeric: true },
            ]}
          >
            {student.questions.map((question) => (
              <tr key={question.questionId}>
                <TableCell className="min-w-48 wrap-anywhere">{question.text}</TableCell>
                <TableCell numeric>{question.timesSeen}</TableCell>
                <TableCell numeric>
                  {question.averagePoints === null
                    ? "–"
                    : formatPoints(question.averagePoints)}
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
