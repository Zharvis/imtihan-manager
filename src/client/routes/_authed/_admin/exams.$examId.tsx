import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { ErrorMessage } from "../../../components/error-message.tsx";
import { ExamEditor } from "../../../components/exam-editor.tsx";
import { Muted, PageHeader, SectionTitle } from "../../../components/page.tsx";
import { formatPoints, joinNames } from "../../../lib/format.ts";
import { useOrganization } from "../../../lib/organization.ts";
import {
  classesQuery,
  examQuery,
  placesQuery,
  questionsQuery,
} from "../../../lib/queries.ts";

export const Route = createFileRoute("/_authed/_admin/exams/$examId")({
  component: ExamPage,
});

function ExamPage() {
  const { examId } = Route.useParams();
  const organization = useOrganization();
  const exam = useQuery(examQuery(organization.id, examId));
  const classes = useQuery(classesQuery(organization.id));
  const places = useQuery(placesQuery(organization.id));
  const questions = useQuery(questionsQuery(organization.id));

  if (!exam.data || !classes.data || !places.data || !questions.data) {
    const error = exam.error ?? classes.error ?? places.error ?? questions.error;
    return error ? <ErrorMessage error={error} /> : <p>Yükleniyor…</p>;
  }
  if (exam.data.status === "draft") {
    return (
      <ExamEditor
        key={examId}
        exam={{
          ...exam.data,
          sections: exam.data.sections.map((section) => ({
            ...section,
            slots: section.slots.map((slot) => ({
              id: slot.id,
              maxPoints: slot.maxPoints,
              questionIds: slot.questions.map(({ id }) => id),
            })),
          })),
        }}
        classes={classes.data}
        places={places.data}
        questions={questions.data}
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
        {joinNames(
          classes.data
            .filter(({ id }) => classIds.includes(id))
            .map(({ name }) => name),
          ", ",
        )}
      </p>
      {sections.map((section) => (
        <section key={section.id} className="flex flex-col gap-2">
          <SectionTitle>
            <bdi>{section.title}</bdi>
          </SectionTitle>
          <ol className="flex flex-col gap-3">
            {section.slots.map((slot, index) => (
              <li key={slot.id}>
                {index + 1}. soru{" "}
                <Muted>
                  {formatPoints(slot.maxPoints ?? 0)} puan ·{" "}
                  {slot.questions.length} sorudan biri çekilir
                </Muted>
                <ul className="list-inside list-disc wrap-anywhere">
                  {slot.questions.map(({ id, text, archived }) => (
                    <li key={id}>
                      <bdi>{text}</bdi>
                      {archived && <Muted> · arşivde, çekilmez</Muted>}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}
