import {
  useIsMutating,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { createFileRoute, Navigate, useBlocker } from "@tanstack/react-router";
import { parseResponse } from "hono/client";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { fillNumber } from "../../../shared/number-question.ts";
import type { ScoreInput } from "../../../shared/schemas/attempt.ts";
import { calculatePoints } from "../../../shared/scoring.ts";
import { Choice } from "../../components/choice.tsx";
import { ConfirmButton } from "../../components/confirm-button.tsx";
import { ErrorMessage } from "../../components/error-message.tsx";
import { TextareaField } from "../../components/fields.tsx";
import { ScoreSlider } from "../../components/score-slider.tsx";
import { SetTitle } from "../../components/set-title.tsx";
import { Muted, PageHeader, SectionTitle, WrittenText } from "../../components/page.tsx";
import { Card } from "../../components/ui/card.tsx";
import { Badge, Message } from "../../components/ui/status.tsx";
import { Button } from "../../components/ui/button.tsx";
import { api, request } from "../../lib/api.ts";
import { formatPointRange, formatPoints } from "../../lib/format.ts";
import { markOptions } from "../../lib/labels.ts";
import { useOrganization } from "../../lib/organization.ts";
import {
  attemptKey,
  attemptQuery,
  orgKey,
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

  if (!attempt.data) {
    return attempt.error ? (
      <ErrorMessage error={attempt.error} />
    ) : (
      <p>Yükleniyor…</p>
    );
  }
  if (
    attempt.data.status !== "in_progress" ||
    attempt.data.examinerId !== organization.userId
  ) {
    return <Navigate to="/results/$attemptId" params={{ attemptId }} replace />;
  }
  return <TestingScreen key={attemptId} attempt={attempt.data} />;
}

function applyScore(draw: AttemptDraw, input: ScoreInput): AttemptDraw {
  const note = input.note ?? draw.note;
  if (draw.criteria.length === 0) {
    const points = input.points === undefined ? draw.points : input.points;
    return { ...draw, points, note };
  }
  const marks = { ...draw.marks };
  for (const [id, mark] of Object.entries(input.marks ?? {})) {
    if (mark === null) delete marks[id];
    else marks[id] = mark;
  }
  const points = calculatePoints(draw.criteria, marks, draw);
  return { ...draw, marks, points, note };
}

const updateDraw = (
  attempt: AttemptDetail,
  drawId: string,
  update: (draw: AttemptDraw) => AttemptDraw,
): AttemptDetail => ({
  ...attempt,
  sections: attempt.sections.map((section) => ({
    ...section,
    slots: section.slots.map((slot) =>
      slot.draw?.id === drawId ? { ...slot, draw: update(slot.draw) } : slot,
    ),
  })),
});

/** Tells what's asked apart: replacing its number keeps the draw's ID. */
const askedKey = ({ id, number }: Pick<AttemptDraw, "id" | "number">) =>
  `${id} ${number}`;

/** Shows each change at once, and saves them one after another in order. */
function useAttemptActions(attemptId: string) {
  const queryClient = useQueryClient();
  const organization = useOrganization();
  const queryKey = attemptKey(organization.id, attemptId);
  const mutationKey = ["attempt", attemptId];
  const scope = { id: `attempt-${attemptId}` };
  const param = { id: attemptId };

  // Draws with a change the server doesn't have. The ref is for callbacks that
  // run between renders.
  const unsavedRef = useRef<ReadonlySet<string>>(new Set());
  const [unsaved, setUnsaved] = useState<ReadonlySet<string>>(new Set());
  function markUnsaved(drawId: string, isUnsaved: boolean) {
    const next = new Set(unsavedRef.current);
    if (isUnsaved) next.add(drawId);
    else next.delete(drawId);
    unsavedRef.current = next;
    setUnsaved(next);
  }

  // Questions and numbers that were replaced, by `askedKey`. A score queued
  // behind that is dropped.
  const replacedRef = useRef(new Set<string>());
  const isReplaced = (draw: AttemptDraw) =>
    replacedRef.current.has(askedKey(draw));

  // Refetching earlier would undo changes still waiting to be saved.
  async function refresh() {
    if (
      unsavedRef.current.size === 0 &&
      queryClient.isMutating({ mutationKey }) === 1
    ) {
      await queryClient.invalidateQueries({ queryKey: orgKey(organization.id) });
    }
  }

  useBlocker({
    shouldBlockFn: () =>
      unsavedRef.current.size > 0 &&
      !window.confirm("Kaydedilemeyen değişiklikler silinsin mi?"),
    enableBeforeUnload: () =>
      unsavedRef.current.size > 0 || queryClient.isMutating({ mutationKey }) > 0,
  });

  const saveScore = (drawId: string, json: ScoreInput) =>
    request(
      parseResponse(
        api.attempts[":id"].draws[":drawId"].$patch({
          param: { ...param, drawId },
          json,
        }),
      ),
    );

  const score = useMutation({
    mutationKey,
    scope,
    mutationFn: async ({
      draw,
      input,
    }: {
      /** As it was on screen when the score was given. */
      draw: AttemptDraw;
      input: ScoreInput;
    }) => {
      if (!isReplaced(draw)) await saveScore(draw.id, input);
    },
    onMutate: async ({ draw: scored, input }) => {
      if (isReplaced(scored)) return;
      queryClient.setQueryData<AttemptDetail>(
        queryKey,
        (attempt) =>
          attempt &&
          updateDraw(attempt, scored.id, (draw) => applyScore(draw, input)),
      );
      await queryClient.cancelQueries({ queryKey });
    },
    onError: (_error, { draw }) => markUnsaved(draw.id, true),
    onSettled: refresh,
  });

  const retry = useMutation({
    mutationKey,
    scope,
    mutationFn: async () => {
      const attempt = queryClient.getQueryData<AttemptDetail>(queryKey);
      const slots = attempt?.sections.flatMap((section) => section.slots) ?? [];
      for (const { draw } of slots) {
        if (!draw || !unsavedRef.current.has(draw.id)) continue;
        await saveScore(
          draw.id,
          draw.criteria.length > 0
            ? { marks: draw.marks, note: draw.note }
            : { points: draw.points, note: draw.note },
        );
        markUnsaved(draw.id, false);
      }
      score.reset();
    },
    onSettled: refresh,
  });

  // Slots being drawn for, so that coming back to one doesn't ask twice.
  const drawingRef = useRef(new Set<string>());
  const draw = useMutation({
    mutationKey,
    scope,
    mutationFn: (slotId: string) =>
      request(
        parseResponse(
          api.attempts[":id"].slots[":slotId"].draw.$post({
            param: { ...param, slotId },
          }),
        ),
      ),
    onSettled: async (_draw, _error, slotId) => {
      await refresh();
      drawingRef.current.delete(slotId);
    },
  });
  function drawSlot(slotId: string) {
    if (drawingRef.current.has(slotId)) return;
    drawingRef.current.add(slotId);
    draw.mutate(slotId);
  }
  const reroll = useMutation({
    mutationKey,
    scope,
    mutationFn: ({ draws }: { slotId: string; draws: AttemptDraw[] }) =>
      request(
        parseResponse(
          api.attempts[":id"].draws[":drawId"].reroll.$post({
            param: { ...param, drawId: draws[0]!.id },
          }),
        ),
      ),
    onSuccess: (_draw, { draws }) => {
      for (const replaced of draws) {
        replacedRef.current.add(askedKey(replaced));
        markUnsaved(replaced.id, false);
      }
    },
    onSettled: refresh,
  });
  const replaceNumber = useMutation({
    mutationKey,
    scope,
    mutationFn: (replaced: AttemptDraw) =>
      request(
        parseResponse(
          api.attempts[":id"].draws[":drawId"]["replace-number"].$post({
            param: { ...param, drawId: replaced.id },
          }),
        ),
      ),
    onSuccess: (saved, replaced) => {
      replacedRef.current.add(askedKey(replaced));
      markUnsaved(replaced.id, false);
      // A refresh may have to wait for other changes.
      queryClient.setQueryData<AttemptDetail>(
        queryKey,
        (attempt) =>
          attempt &&
          updateDraw(attempt, saved.id, (draw) => ({ ...draw, ...saved })),
      );
    },
    onSettled: refresh,
  });
  const finish = useMutation({
    mutationKey,
    scope,
    mutationFn: async () => {
      if (unsavedRef.current.size > 0) {
        throw new Error("Önce kaydedilemeyen değişiklikleri kaydedin.");
      }
      return request(
        parseResponse(api.attempts[":id"].finish.$post({ param })),
      );
    },
    onSettled: refresh,
  });
  const cancel = useMutation({
    mutationKey,
    scope,
    mutationFn: () =>
      request(parseResponse(api.attempts[":id"].cancel.$post({ param }))),
    onSuccess: () => {
      unsavedRef.current = new Set();
    },
    onSettled: refresh,
  });

  return {
    score,
    retry,
    draw,
    drawSlot,
    reroll,
    replaceNumber,
    finish,
    cancel,
    hasUnsaved: unsaved.size > 0,
    isSaving: useIsMutating({ mutationKey }) > 0,
  };
}

function TestingScreen({ attempt }: { attempt: AttemptDetail }) {
  const actions = useAttemptActions(attempt.id);
  const slots = attempt.sections.flatMap((section) =>
    section.slots.map((slot) => ({ ...slot, sectionTitle: section.title })),
  );
  const isScored = (slot: (typeof slots)[number]) =>
    slot.draw !== null && slot.draw.points !== null;
  const [index, setIndex] = useState(() =>
    Math.max(
      slots.findIndex((slot) => !isScored(slot)),
      0,
    ),
  );
  const slot = slots[index]!;
  // A question set fills all of these at once, and is replaced as a whole.
  const together = slot.linkId
    ? slots.filter(({ linkId }) => linkId === slot.linkId)
    : [slot];
  const togetherIds = together.map(({ id }) => id);
  const togetherDraws = together.flatMap(({ draw }) => draw ?? []);
  const showFirst = () => setIndex(slots.indexOf(together[0]!));
  /** A question set that isn't drawn yet opens at its first question. */
  function goTo(position: number) {
    const { draw, linkId } = slots[position]!;
    setIndex(
      draw || !linkId
        ? position
        : slots.findIndex((other) => other.linkId === linkId),
    );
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
  const drawError = isDrawn
    ? (togetherIds.includes(actions.reroll.variables?.slotId ?? "") &&
        actions.reroll.error) ||
      (actions.replaceNumber.variables?.id === slot.draw?.id &&
        actions.replaceNumber.error)
    : actions.draw.variables === slot.id && actions.draw.error;
  const isDrawing =
    actions.draw.isPending ||
    actions.reroll.isPending ||
    actions.replaceNumber.isPending;
  const beingReplaced = [
    ...(actions.reroll.isPending ? actions.reroll.variables.draws : []),
    ...(actions.replaceNumber.isPending
      ? [actions.replaceNumber.variables]
      : []),
  ].map(({ id }) => id);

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
              ` · setin ${together.indexOf(slot) + 1}/${together.length}. sorusu`}
          </Muted>
        </SectionTitle>
        {slot.draw ? (
          <div
            key={askedKey(slot.draw)}
            inert={beingReplaced.includes(slot.draw.id)}
            className="flex flex-col gap-4 inert:opacity-60"
          >
            <DrawPanel
              draw={slot.draw}
              onScore={(input) =>
                actions.score.mutate({ draw: slot.draw!, input })
              }
            />
          </div>
        ) : actions.isSaving ? (
          <p>Yükleniyor…</p>
        ) : actions.hasUnsaved ? (
          <p>Kaydedilemeyen değişiklikler kaydedilince soru görünecek.</p>
        ) : (
          <Button
            variant="solid"
            className="self-start"
            onClick={() => actions.drawSlot(slot.id)}
          >
            {slot.linkId ? "Soru seti çek" : "Soru çek"}
          </Button>
        )}
        <ErrorMessage error={drawError || null} />
        <div className="flex flex-wrap gap-2">
          {slot.draw && slot.draw.number !== null && (
            <ReplaceButton
              kind="number"
              draws={[slot.draw]}
              disabled={isDrawing}
              onReplace={() => {
                actions.reroll.reset();
                actions.replaceNumber.mutate(slot.draw!);
              }}
            />
          )}
          {slot.draw && (
            <ReplaceButton
              kind={slot.linkId ? "set" : "question"}
              draws={togetherDraws}
              disabled={isDrawing}
              onReplace={() => {
                actions.replaceNumber.reset();
                actions.reroll.mutate(
                  { slotId: slot.id, draws: togetherDraws },
                  { onSuccess: showFirst },
                );
              }}
            />
          )}
          <span className="grow" />
          <Button
            disabled={index === 0}
            onClick={() => goTo(index - 1)}
          >
            Önceki
          </Button>
          <Button
            disabled={index === slots.length - 1}
            onClick={() => goTo(index + 1)}
          >
            Sonraki
          </Button>
        </div>
      </Card>

      {actions.hasUnsaved && (
        <Message
          status="danger"
          role="alert"
          className="flex flex-wrap items-center gap-2"
        >
          <span className="grow">
            Bazı değişiklikler kaydedilemedi.{" "}
            {(actions.retry.error ?? actions.score.error)?.message}
          </span>
          <Button
            disabled={actions.retry.isPending}
            onClick={() => actions.retry.mutate()}
          >
            Tekrar kaydet
          </Button>
        </Message>
      )}
      <ErrorMessage error={actions.finish.error ?? actions.cancel.error} />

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
          disabled={actions.cancel.isPending}
          onConfirm={() => actions.cancel.mutate()}
        >
          Sınavı iptal et
        </ConfirmButton>
        <ConfirmButton
          solid
          destructive={false}
          title="Sınav bitirilsin mi?"
          description="Puanlar kilitlenir. Sınavı yalnızca bir yönetici yeniden açabilir."
          confirmLabel="Evet, bitir"
          disabled={
            unscored > 0 || actions.hasUnsaved || actions.finish.isPending
          }
          onConfirm={() => actions.finish.mutate()}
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

function ReplaceButton({
  kind,
  draws,
  disabled,
  onReplace,
}: {
  kind: keyof typeof REPLACE_TEXTS;
  /** The ones that lose their score. */
  draws: AttemptDraw[];
  disabled: boolean;
  onReplace: () => void;
}) {
  const { label, agentConfirm, title, description } = REPLACE_TEXTS[kind];
  const hasScore = draws.some(
    ({ points, note, marks }) =>
      points !== null || note !== "" || Object.keys(marks).length > 0,
  );
  if (!hasScore) {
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
      description={description}
      confirmLabel="Evet, değiştir"
      disabled={disabled}
      onConfirm={onReplace}
    >
      {label}
    </ConfirmButton>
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
