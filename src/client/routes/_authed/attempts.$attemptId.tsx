import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { fillNumber } from "../../../shared/number-question.ts";
import type { ScoreInput } from "../../../shared/schemas/attempt.ts";
import { isFixed, isWrittenInExam } from "../../../shared/slot-kinds.ts";
import { Choice } from "../../components/choice.tsx";
import { ConfirmButton } from "../../components/confirm-button.tsx";
import { ErrorMessage } from "../../components/error-message.tsx";
import { Lockable } from "../../components/lockable.tsx";
import { TextareaField } from "../../components/fields.tsx";
import { ScoreSlider } from "../../components/score-slider.tsx";
import { SetTitle } from "../../components/set-title.tsx";
import { Muted, PageHeader, SectionTitle, WrittenText } from "../../components/page.tsx";
import { Card } from "../../components/ui/card.tsx";
import { Badge, Message } from "../../components/ui/status.tsx";
import { Button } from "../../components/ui/button.tsx";
import { useAttemptActions } from "../../lib/attempt-actions.ts";
import { useExamChoice } from "../../lib/exam-choice.ts";
import {
  drawKey,
  findReplacement,
  isSetNamedAfter,
  listSlots,
  type ReplacedPart,
  type Replacement,
} from "../../lib/attempt-draws.ts";
import { formatPointRange, formatPoints } from "../../lib/format.ts";
import { markOptions } from "../../lib/labels.ts";
import { API_ERRORS } from "../../lib/messages.ts";
import { useOrganization } from "../../lib/organization.ts";
import {
  attemptQuery,
  type AttemptDetail,
  type AttemptDraw,
} from "../../lib/queries.ts";

export const Route = createFileRoute("/_authed/attempts/$attemptId")({
  component: AttemptPage,
});

function AttemptPage() {
  const { attemptId } = Route.useParams();
  const organization = useOrganization();
  const attempt = useQuery({
    ...attemptQuery(organization.id, attemptId),
    // A refetch could briefly undo a mark that's still being saved.
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const [isFinishing, setIsFinishing] = useState(false);
  const examChoice = useExamChoice(organization.id, organization.userId);

  if (!attempt.data) {
    return attempt.error ? (
      <ErrorMessage error={attempt.error} />
    ) : (
      <p>Yükleniyor…</p>
    );
  }
  // On to the next student. The result stays closed, because this one may
  // still see the screen.
  if (isFinishing && attempt.data.status === "finished") {
    return <Navigate to="/" replace />;
  }
  if (
    attempt.data.status !== "in_progress" ||
    attempt.data.examinerId !== organization.userId
  ) {
    // It may have been reopened since it was cached.
    if (attempt.isFetching) return <p>Yükleniyor…</p>;
    return <Navigate to="/results/$attemptId" params={{ attemptId }} replace />;
  }
  return (
    <TestingScreen
      key={attemptId}
      attempt={attempt.data}
      onFinish={() => {
        setIsFinishing(true);
        // The next student is one of this exam's, also if it was resumed.
        examChoice.remember(attempt.data.examId);
      }}
    />
  );
}

function TestingScreen({
  attempt,
  onFinish,
}: {
  attempt: AttemptDetail;
  onFinish: () => void;
}) {
  const actions = useAttemptActions(attempt.id);
  const slots = listSlots(attempt);
  const isScored = (slot: (typeof slots)[number]) =>
    slot.draw !== null && slot.draw.points !== null;
  const [index, setIndex] = useState(() =>
    Math.max(
      slots.findIndex((slot) => !isScored(slot)),
      0,
    ),
  );
  const slot = slots[index]!;
  // One that was replaced stays until the new one is loaded, but takes no input.
  const openDraw = slot.draw?.status === "open" ? slot.draw : null;
  const showSlot = (id: string) =>
    setIndex(slots.findIndex((other) => other.id === id));
  /**
   * A question set that isn't drawn yet opens at its first question, and so
   * does a fixed slot at the question or set it belongs to.
   */
  function goTo(position: number) {
    const { id, draw, togetherIds, owners } = slots[position]!;
    const [owner] = owners;
    if (draw) showSlot(id);
    else showSlot(owner && !owner.draw ? owner.id : togetherIds[0]!);
  }

  // Opening a question draws it. One that's never opened doesn't count as seen.
  // After a failure, the examiner decides when to try again.
  const isDrawn = slot.draw !== null;
  const drawOpened = useEffectEvent(actions.drawSlot);
  useEffect(() => {
    if (!isDrawn) drawOpened(slot.id);
  }, [slot.id, isDrawn]);

  const unscored = slots.filter((candidate) => !isScored(candidate)).length;
  const total = slots.reduce((sum, { draw }) => sum + (draw?.points ?? 0), 0);
  const { runs, isDrawing } = actions;
  const { isBeingReplaced, error } = actions.statusOf(slot.id, openDraw);
  async function replace(part: ReplacedPart, draw: AttemptDraw) {
    const isReplaced = await actions.replace(part, draw);
    if (isReplaced && part === "question") showSlot(slot.togetherIds[0]!);
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={attempt.studentName}>
        <Muted>
          <bdi>{attempt.className}</bdi> · <bdi>{attempt.examTitle}</bdi>
        </Muted>
      </PageHeader>

      <nav aria-label="Sorular" className="flex flex-col gap-3">
        {attempt.sections.map((section) => (
          <div key={section.id} className="flex flex-wrap items-center gap-2">
            <h2 className="w-full text-sm font-semibold">
              <bdi>{section.title}</bdi>
            </h2>
            {section.slots.map(({ id }) => {
              const position = slots.findIndex((other) => other.id === id);
              const { maxPoints, draw } = slots[position]!;
              return (
                <Button
                  key={id}
                  aria-current={position === index ? "step" : undefined}
                  className="tabular-nums"
                  onClick={() => goTo(position)}
                >
                  {position + 1}. soru (
                  {draw && draw.points !== null
                    ? `${formatPoints(draw.points)}/${formatPoints(maxPoints)}`
                    : draw
                      ? "puanlanmadı"
                      : "çekilmedi"}
                  )
                </Button>
              );
            })}
          </div>
        ))}
      </nav>

      <Card aria-labelledby="slot-title" className="flex flex-col gap-6">
        <SectionTitle id="slot-title">
          <bdi>{slot.sectionTitle}</bdi> · {index + 1}. soru{" "}
          <Muted className="text-sm font-normal">
            · {formatPointRange(slot)} puan
            {slot.linkId &&
              ` · setin ${slot.togetherIds.indexOf(slot.id) + 1}/${slot.togetherIds.length}. sorusu`}
            {isFixed(slot) && " · sabit soru"}
          </Muted>
        </SectionTitle>
        {openDraw ? (
          <Lockable
            key={drawKey(openDraw)}
            isLocked={isBeingReplaced}
            className="flex flex-col gap-4"
          >
            <OwnerText draw={slot.owners[0]?.draw} />
            <DrawPanel
              draw={openDraw}
              onScore={(input) => actions.score(openDraw, input)}
            />
          </Lockable>
        ) : actions.isSaving ? (
          <p>Yükleniyor…</p>
        ) : (
          <Button
            variant="solid"
            className="self-start"
            onClick={() => void actions.drawSlot(slot.id)}
          >
            {slot.linkId
              ? "Soru seti çek"
              : isFixed(slot)
                ? "Soruyu aç"
                : "Soru çek"}
          </Button>
        )}
        <ErrorMessage error={error} />
        <div className="flex flex-wrap gap-2">
          {openDraw && openDraw.number !== null && (
            <ReplaceButton
              kind="number"
              replacement={findReplacement(attempt, openDraw, "number")}
              disabled={isDrawing}
              onReplace={() => void replace("number", openDraw)}
            />
          )}
          {openDraw && !isWrittenInExam(slot) && (
            <ReplaceButton
              kind={slot.linkId ? "set" : "question"}
              replacement={findReplacement(attempt, openDraw, "question")}
              disabled={isDrawing}
              onReplace={() => void replace("question", openDraw)}
            />
          )}
          <div className="ml-auto flex gap-2">
            <Button disabled={index === 0} onClick={() => goTo(index - 1)}>
              Önceki
            </Button>
            <Button
              disabled={index === slots.length - 1}
              onClick={() => goTo(index + 1)}
            >
              Sonraki
            </Button>
          </div>
        </div>
      </Card>

      {actions.hasLostChange && (
        <Message status="danger" role="alert">
          {API_ERRORS.draw_changed}
        </Message>
      )}
      {actions.hasUnsaved && (
        <Message
          status="danger"
          role="alert"
          className="flex flex-wrap items-center gap-2"
        >
          <span className="grow">
            Bazı değişiklikler kaydedilemedi.{" "}
            {(runs.retry?.error ?? runs.score?.error)?.message}
          </span>
          <Button
            disabled={runs.retry?.isPending}
            onClick={() => void actions.retry()}
          >
            Tekrar kaydet
          </Button>
        </Message>
      )}
      <ErrorMessage error={runs.finish?.error ?? runs.cancel?.error ?? null} />

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex grow flex-wrap items-center gap-2">
          <span className="font-semibold tabular-nums">
            Toplam: {formatPoints(total)} / {formatPoints(attempt.maxPoints)}
          </span>
          {unscored > 0 && (
            <Badge status="warning">{unscored} soru puanlanmadı</Badge>
          )}
          {!actions.hasUnsaved && (
            <Muted>{actions.isSaving ? "Kaydediliyor…" : "Kaydedildi"}</Muted>
          )}
        </div>
        <ConfirmButton
          title="Sınav iptal edilsin mi?"
          description="Çekilen sorular görülmüş sayılır, ama puanları silinir. Bu işlem geri alınamaz."
          confirmLabel="Evet, iptal et"
          disabled={runs.cancel?.isPending}
          onConfirm={() => void actions.cancel()}
        >
          Sınavı iptal et
        </ConfirmButton>
        <ConfirmButton
          variant="solid"
          destructive={false}
          title="Sınav bitirilsin mi?"
          description="Puanlar kilitlenir. Sınavı yalnızca bir yönetici yeniden açabilir."
          confirmLabel="Evet, bitir"
          disabled={
            unscored > 0 || actions.hasUnsaved || runs.finish?.isPending
          }
          onConfirm={() => {
            onFinish();
            void actions.finish();
          }}
        >
          Sınavı bitir
        </ConfirmButton>
      </div>
    </div>
  );
}

const REPLACE_TEXTS = {
  question: {
    label: "Başka soru çek",
    agentConfirm: "Çekilen soruyu değiştirir. Eski soru görülmüş sayılır.",
    title: "Soru değiştirilsin mi?",
    description: "Bu soruya verdiğiniz puan sayılmaz.",
  },
  set: {
    label: "Başka set çek",
    agentConfirm:
      "Çekilen setin bütün sorularını değiştirir. Eski sorular görülmüş sayılır.",
    title: "Soru seti değiştirilsin mi?",
    description:
      "Setin bütün soruları değişir ve verdiğiniz puanlar sayılmaz.",
  },
  number: {
    label: "Başka sayı çek",
    agentConfirm:
      "Sorudaki sayıyı değiştirir. Eski sayı bu sınavda bir daha çıkmaz.",
    title: "Sayı değiştirilsin mi?",
    description: "Soru aynı kalır. Bu soruya verdiğiniz puan ve not silinir.",
  },
};

const hasScore = ({ points, note, marks }: AttemptDraw) =>
  points !== null || note !== "" || Object.keys(marks).length > 0;

function ReplaceButton({
  kind,
  replacement: { replaced, fixed },
  disabled,
  onReplace,
}: {
  kind: keyof typeof REPLACE_TEXTS;
  replacement: Replacement;
  disabled: boolean;
  onReplace: () => void;
}) {
  const { label, agentConfirm, title, description } = REPLACE_TEXTS[kind];
  const losesFixed = fixed.some(hasScore);
  if (!losesFixed && !replaced.some(hasScore)) {
    return (
      <Button
        data-agent-confirm={agentConfirm}
        disabled={disabled}
        onClick={onReplace}
      >
        {label}
      </Button>
    );
  }
  return (
    <ConfirmButton
      title={title}
      description={
        losesFixed
          ? `${description} Buna bağlı sabit soruların puan ve notları da silinir.`
          : description
      }
      confirmLabel="Evet, değiştir"
      disabled={disabled}
      onConfirm={onReplace}
    >
      {label}
    </ConfirmButton>
  );
}

/** The question or set that a fixed slot belongs to. */
function OwnerText({ draw }: { draw: AttemptDraw | null | undefined }) {
  if (!draw) return null;
  // The name of an untitled set has the range where its first question's number goes.
  const title = isSetNamedAfter(draw) ? null : draw.setTitle;
  return (
    <Muted className="line-clamp-3 wrap-anywhere">
      {draw.setTitle ? "Soru seti: " : "Soru: "}
      <bdi>{title ?? fillNumber(draw.questionText, draw)}</bdi>
    </Muted>
  );
}

/** Up to this many steps above the lowest score get a button each. More get a slider. */
const MAX_BUTTON_STEPS = 10;

function DrawPanel({
  draw,
  onScore,
}: {
  draw: AttemptDraw;
  onScore: (input: ScoreInput) => void;
}) {
  const { minPoints, maxPoints } = draw;
  const steps = (maxPoints - minPoints) * 2;
  return (
    <>
      <SetTitle draw={draw} />
      <WrittenText className="text-xl">{fillNumber(draw.questionText, draw)}</WrittenText>
      {draw.modelAnswer && (
        <div>
          <h3 className="text-sm font-semibold">Örnek cevap</h3>
          <WrittenText>{fillNumber(draw.modelAnswer, draw)}</WrittenText>
        </div>
      )}
      {draw.criteria.length > 0 ? (
        <>
          {draw.criteria.map((criterion) => (
            <div key={criterion.id} className="flex flex-col gap-1.5">
              <span className="wrap-anywhere">
                <bdi>{criterion.label}</bdi>
                {criterion.kind === "count" && (
                  <Muted> (toplam {criterion.maxCount})</Muted>
                )}
              </span>
              {criterion.kind === "count" &&
              (criterion.maxCount ?? 0) > MAX_BUTTON_STEPS ? (
                <ScoreSlider
                  label={criterion.label}
                  max={criterion.maxCount!}
                  step={1}
                  value={draw.marks[criterion.id] ?? null}
                  onChange={(mark) =>
                    onScore({ marks: { [criterion.id]: mark } })
                  }
                />
              ) : (
                <Choice
                  label={criterion.label}
                  options={markOptions(criterion)}
                  value={draw.marks[criterion.id]?.toString() ?? null}
                  onChange={(value) =>
                    onScore({ marks: { [criterion.id]: Number(value) } })
                  }
                />
              )}
            </div>
          ))}
          <p>
            Puan:{" "}
            <output className="font-semibold tabular-nums">
              {draw.points === null
                ? "tüm ölçütleri işaretleyin"
                : `${formatPoints(draw.points)} / ${formatPoints(maxPoints)}`}
            </output>
          </p>
        </>
      ) : (
        <div className="flex flex-col gap-1.5">
          <span>Puan</span>
          {steps > MAX_BUTTON_STEPS ? (
            <ScoreSlider
              label="Puan"
              min={minPoints}
              max={maxPoints}
              step={0.5}
              value={draw.points}
              onChange={(points) => onScore({ points })}
            />
          ) : (
            <Choice
              label="Puan"
              options={Array.from({ length: steps + 1 }, (_, step) => {
                const points = minPoints + step / 2;
                return { value: String(points), label: formatPoints(points) };
              })}
              value={draw.points?.toString() ?? null}
              onChange={(value) => onScore({ points: Number(value) })}
            />
          )}
        </div>
      )}
      <NoteField initial={draw.note} onSave={(note) => onScore({ note })} />
    </>
  );
}

const NOTE_DELAY = 500;

function NoteField({
  initial,
  onSave,
}: {
  initial: string;
  onSave: (note: string) => void;
}) {
  const [text, setText] = useState(initial);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const flush = useRef(() => {});
  useEffect(() => () => flush.current(), []);

  return (
    <TextareaField
      label="Not"
      maxLength={5000}
      value={text}
      onValueChange={(next: string, { source }) => {
        setText(next);
        clearTimeout(timer.current);
        flush.current = () => {
          clearTimeout(timer.current);
          flush.current = () => {};
          onSave(next);
        };
        // An agent sets the whole note at once, and may finish the exam next.
        if (source === "agent") flush.current();
        else timer.current = setTimeout(() => flush.current(), NOTE_DELAY);
      }}
      onBlur={() => flush.current()}
    />
  );
}
