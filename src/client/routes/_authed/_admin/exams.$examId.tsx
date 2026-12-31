import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { fillNumber, type NumberRange } from "../../../../shared/number-question.ts";
import {
  isFixed,
  isLinked,
  isNumberSlot,
  isWrittenInExam,
} from "../../../../shared/slot-kinds.ts";
import { CopyExamButton } from "../../../components/copy-exam-button.tsx";
import { DeleteResultsButton } from "../../../components/delete-results-button.tsx";
import { ErrorMessage } from "../../../components/error-message.tsx";
import { ExamEditor } from "../../../components/exam-editor.tsx";
import { Muted, PageHeader } from "../../../components/page.tsx";
import { CreatedSlot, SlotNumber } from "../../../components/slot-row.tsx";
import { Card, CardBand, CardTitle } from "../../../components/ui/card.tsx";
import { Badge } from "../../../components/ui/status.tsx";
import { formatPointRange, formatPoints, joinNames } from "../../../lib/format.ts";
import { ARCHIVED_NOTE, slotRange } from "../../../lib/labels.ts";
import { useOrganization } from "../../../lib/organization.ts";
import { bankQuestion, bankSet } from "../../../lib/places.ts";
import { slotsMaximum, withNumbers } from "../../../lib/slots.ts";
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
                : isWrittenInExam(slot)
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
  const total = slotsMaximum(sections.flatMap(({ slots }) => slots));
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={title}>
        <Badge status="success">Oluşturuldu</Badge>
        <Muted className="tabular-nums">{formatPoints(total)} puan</Muted>
        <CopyExamButton exam={{ id: examId, title }} />
        <DeleteResultsButton exam={{ id: examId, title }} />
      </PageHeader>
      <Card className="flex flex-col gap-2">
        <p>
          {exam.data.archivedAt
            ? "Bu sınav arşivde: yeniden yapılamaz ve düzenlenemez."
            : "Bu sınav görevlilere açık ve artık düzenlenemez."}
        </p>
        <p>
          <Muted>Sınıflar:</Muted>{" "}
          {joinNames(
            classes.data
              .filter(({ id }) => classIds.includes(id))
              .map(({ name }) => name),
            ", ",
          )}
        </p>
      </Card>
      {sections.map((section) => (
        <Card key={section.id} size="flush">
          <CardBand className="justify-between">
            <CardTitle>
              <bdi>{section.title}</bdi>
            </CardTitle>
          </CardBand>
          <ol className="divide-y divide-(--ui-border)">
            {withNumbers(section.slots).map(({ slot, first }) =>
              isLinked(slot) ? (
                <LinkedSlots key={slot.id} slot={slot} first={first} />
              ) : isFixed(slot) ? (
                <CreatedSlot
                  key={slot.id}
                  number={<SlotNumber first={first} />}
                  label={`${first}. soru`}
                  facts={`${createdRange(slot)} puan · sabit soru`}
                >
                  <bdi>{slot.heading}</bdi>
                </CreatedSlot>
              ) : isNumberSlot(slot) ? (
                <CreatedSlot
                  key={slot.id}
                  number={<SlotNumber first={first} />}
                  label={`${first}. soru`}
                  facts={`${createdRange(slot)} puan · sayı sorusu`}
                >
                  <bdi>{fillNumber(slot.numberText, slot)}</bdi>
                </CreatedSlot>
              ) : (
                <CreatedSlot
                  key={slot.id}
                  number={<SlotNumber first={first} />}
                  label={`${first}. soru`}
                  facts={`${createdRange(slot)} puan · ${slot.questions.length} sorudan biri çekilir`}
                >
                  <ul className="flex flex-col gap-1">
                    {slot.questions.map((question) => (
                      <li key={question.id}>
                        <bdi>{fillNumber(question.text, question)}</bdi>
                        {question.archived && (
                          <Muted> · {ARCHIVED_NOTE}</Muted>
                        )}
                      </li>
                    ))}
                  </ul>
                </CreatedSlot>
              ),
            )}
          </ol>
        </Card>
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
  const { length } = slot.linkedPoints;
  return (
    <CreatedSlot
      number={<SlotNumber first={first} length={length} />}
      label={`${slotRange(first, length)} soru`}
      facts={`${slot.linkedPoints.map(createdRange).join(" + ")} puan · ${slot.sets.length} soru setinden biri çekilir`}
    >
      <ul className="flex flex-col gap-3">
        {slot.sets.map(({ id, title, archived, questions }) => (
          <li key={id}>
            {title ? <bdi>{title}</bdi> : "Adsız set"}
            {archived && <Muted> · {ARCHIVED_NOTE}</Muted>}
            <ol className="mt-1 flex list-outside list-decimal flex-col gap-1 ps-6 marker:text-(--ui-muted-foreground)">
              {questions.map((question) => (
                <li key={question.id}>
                  <bdi>{fillNumber(question.text, question)}</bdi>
                </li>
              ))}
            </ol>
          </li>
        ))}
      </ul>
    </CreatedSlot>
  );
}
