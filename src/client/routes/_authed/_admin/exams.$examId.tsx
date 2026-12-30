import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { fillNumber, type NumberRange } from "../../../../shared/number-question.ts";
import { isFixed, isLinked } from "../../../../shared/slot-kinds.ts";
import { ErrorMessage } from "../../../components/error-message.tsx";
import { ExamEditor } from "../../../components/exam-editor.tsx";
import { Muted, PageHeader, SectionTitle } from "../../../components/page.tsx";
import { formatPointRange, formatPoints, joinNames } from "../../../lib/format.ts";
import { slotRange } from "../../../lib/labels.ts";
import { useOrganization } from "../../../lib/organization.ts";
import { bankQuestion, bankSet } from "../../../lib/places.ts";
import { slotMaximum, withNumbers } from "../../../lib/slots.ts";
import {
  classesQuery,
  examQuery,
  placesQuery,
  questionSetsQuery,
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
  const archivedQuestions = useQuery(questionsQuery(organization.id, true));
  const sets = useQuery(questionSetsQuery(organization.id));
  const archivedSets = useQuery(questionSetsQuery(organization.id, true));

  if (
    !exam.data ||
    !classes.data ||
    !places.data ||
    !questions.data ||
    !archivedQuestions.data ||
    !sets.data ||
    !archivedSets.data
  ) {
    const error =
      exam.error ??
      classes.error ??
      places.error ??
      questions.error ??
      archivedQuestions.error ??
      sets.error ??
      archivedSets.error;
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
            slots: section.slots.map((slot) =>
              isLinked(slot)
                ? {
                    id: slot.id,
                    linkedPoints: slot.linkedPoints,
                    setIds: slot.sets.map(({ id }) => id),
                  }
                : isFixed(slot)
                  ? slot
                  : {
                      id: slot.id,
                      minPoints: slot.minPoints,
                      maxPoints: slot.maxPoints,
                      questionIds: slot.questions.map(({ id }) => id),
                    },
            ),
          })),
        }}
        classes={classes.data}
        places={places.data}
        questions={[...questions.data, ...archivedQuestions.data].map(
          (question) => ({
            ...bankQuestion(question),
            archived: question.archivedAt !== null,
          }),
        )}
        sets={[...sets.data, ...archivedSets.data].map(bankSet)}
      />
    );
  }

  const { title, classIds, sections } = exam.data;
  const total = sections
    .flatMap(({ slots }) => slots)
    .reduce((sum, slot) => sum + slotMaximum(slot), 0);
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
            {withNumbers(section.slots).map(({ slot, first }) =>
              isLinked(slot) ? (
                <LinkedSlots key={slot.id} slot={slot} first={first} />
              ) : isFixed(slot) ? (
                <li key={slot.id} className="wrap-anywhere">
                  {first}. soru{" "}
                  <Muted>{createdRange(slot)} puan · sabit soru</Muted>
                  <br />
                  <bdi>{slot.heading}</bdi>
                </li>
              ) : (
                <li key={slot.id}>
                  {first}. soru{" "}
                  <Muted>
                    {createdRange(slot)} puan ·{" "}
                    {slot.questions.length} sorudan biri çekilir
                  </Muted>
                  <ul className="list-inside list-disc wrap-anywhere">
                    {slot.questions.map((question) => (
                      <li key={question.id}>
                        <bdi>{fillNumber(question.text, question)}</bdi>
                        {question.archived && <Muted> · arşivde, çekilmez</Muted>}
                      </li>
                    ))}
                  </ul>
                </li>
              ),
            )}
          </ol>
        </section>
      ))}
    </div>
  );
}

interface CreatedPoints {
  minPoints: number;
  maxPoints: number | null;
}

const createdRange = ({ minPoints, maxPoints }: CreatedPoints) =>
  formatPointRange({ minPoints, maxPoints: maxPoints ?? 0 });

function LinkedSlots({
  slot,
  first,
}: {
  slot: {
    linkedPoints: CreatedPoints[];
    sets: {
      id: string;
      title: string | null;
      archived: boolean;
      questions: ({ id: string; text: string } & NumberRange)[];
    }[];
  };
  first: number;
}) {
  return (
    <li>
      {slotRange(first, slot.linkedPoints.length)} soru{" "}
      <Muted>
        {slot.linkedPoints.map(createdRange).join(" + ")}{" "}
        puan · {slot.sets.length} soru setinden biri çekilir
      </Muted>
      <ul className="list-inside list-disc wrap-anywhere">
        {slot.sets.map(({ id, title, archived, questions }) => (
          <li key={id}>
            {title ? <bdi>{title}</bdi> : "Adsız set"}
            {archived && <Muted> · arşivde, çekilmez</Muted>}
            <ol className="ml-6 list-inside list-decimal">
              {questions.map((question) => (
                <li key={question.id}>
                  <bdi>{fillNumber(question.text, question)}</bdi>
                </li>
              ))}
            </ol>
          </li>
        ))}
      </ul>
    </li>
  );
}
