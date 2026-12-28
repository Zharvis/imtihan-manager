import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { AttemptTable } from "../../components/attempt-table.tsx";
import { ErrorMessage } from "../../components/error-message.tsx";
import { Muted, PageHeader, Table } from "../../components/page.tsx";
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
        <h2 className="text-lg font-semibold">Sınavlar</h2>
        {student.attempts.length > 0 ? (
          <AttemptTable attempts={student.attempts} hideStudent />
        ) : (
          <Muted>Henüz sınav yok.</Muted>
        )}
      </section>
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Gördüğü sorular</h2>
        {student.questions.length > 0 ? (
          <Table
            label="Gördüğü sorular"
            columns={["Soru", "Görülme", "Ortalama puan", "Son puan"]}
          >
            {student.questions.map((question) => (
              <tr key={question.questionId}>
                <td className="wrap-anywhere">{question.text}</td>
                <td>{question.timesSeen}</td>
                <td>
                  {question.averagePoints === null
                    ? "–"
                    : formatPoints(question.averagePoints)}
                </td>
                <td className="whitespace-nowrap">
                  {question.lastPoints === null ||
                  question.lastMaxPoints === null
                    ? "–"
                    : `${formatPoints(question.lastPoints)} / ${formatPoints(question.lastMaxPoints)}`}
                </td>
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
