import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { ErrorMessage } from "../../../components/error-message.tsx";
import { ExamEditor } from "../../../components/exam-editor.tsx";
import { Muted, PageHeader, SectionTitle } from "../../../components/page.tsx";
import { formatPoints } from "../../../lib/format.ts";
import { useOrganization } from "../../../lib/organization.ts";
import {
  categoriesQuery,
  classesQuery,
  examQuery,
} from "../../../lib/queries.ts";

export const Route = createFileRoute("/_authed/_admin/exams/$examId")({
  component: ExamPage,
});

function ExamPage() {
  const { examId } = Route.useParams();
  const organization = useOrganization();
  const exam = useQuery(examQuery(organization.id, examId));
  const classes = useQuery(classesQuery(organization.id));
  const categories = useQuery(categoriesQuery(organization.id));

  if (!exam.data || !classes.data || !categories.data) {
    const error = exam.error ?? classes.error ?? categories.error;
    return error ? <ErrorMessage error={error} /> : <p>Yükleniyor…</p>;
  }
  if (exam.data.status === "draft") {
    return (
      <ExamEditor
        key={examId}
        exam={exam.data}
        classes={classes.data}
        categories={categories.data}
      />
    );
  }

  const { title, classIds, sections } = exam.data;
  const total = sections
    .flatMap(({ slots }) => slots)
    .reduce((sum, slot) => sum + (slot.maxPoints ?? 0), 0);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={title}>
        <Muted>Oluşturuldu · {formatPoints(total)} puan</Muted>
      </PageHeader>
      <p>
        {exam.data.archivedAt
          ? "Bu sınav arşivde: yeniden yapılamaz ve düzenlenemez."
          : "Bu sınav görevlilere açık ve artık düzenlenemez."}
      </p>
      <p>
        Sınıflar:{" "}
        {classes.data
          .filter(({ id }) => classIds.includes(id))
          .map(({ name }) => name)
          .join(", ")}
      </p>
      {sections.map((section) => (
        <section key={section.id} className="flex flex-col gap-2">
          <SectionTitle>{section.title}</SectionTitle>
          <ol className="list-inside list-decimal">
            {section.slots.map((slot) => (
              <li key={slot.id}>
                {slot.categoryName}{" "}
                <Muted>{formatPoints(slot.maxPoints ?? 0)} puan</Muted>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}
