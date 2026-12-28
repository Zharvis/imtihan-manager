import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Button } from "@ui-sdk/react/button";
import { parseResponse } from "hono/client";
import { percentage } from "../../../shared/scoring.ts";
import { ConfirmButton } from "../../components/confirm-button.tsx";
import { ErrorMessage } from "../../components/error-message.tsx";
import { Muted, PageHeader } from "../../components/page.tsx";
import { api, request } from "../../lib/api.ts";
import {
  formatDateTime,
  formatPercent,
  formatPoints,
} from "../../lib/format.ts";
import {
  ATTEMPT_STATUS_LABELS,
  DRAW_STATUS_LABELS,
  markOptions,
} from "../../lib/labels.ts";
import { useOrganization, useOrgMutation } from "../../lib/organization.ts";
import { attemptQuery, type AttemptDraw } from "../../lib/queries.ts";
import { AppLink } from "../../components/app-link.tsx";

export const Route = createFileRoute("/_authed/results/$attemptId")({
  component: Result,
});

const score = (points: number, maxPoints: number) =>
  `${formatPoints(points)} / ${formatPoints(maxPoints)} (${formatPercent(percentage(points, maxPoints))})`;

function Result() {
  const { attemptId } = Route.useParams();
  const organization = useOrganization();
  const { data: attempt, error } = useQuery(
    attemptQuery(organization.id, attemptId),
  );
  const reopen = useOrgMutation(() =>
    request(
      parseResponse(
        api.attempts[":id"].reopen.$post({ param: { id: attemptId } }),
      ),
    ),
  );

  if (!attempt) {
    return error ? <ErrorMessage error={error} /> : <p>Yükleniyor…</p>;
  }
  const isFinished = attempt.status === "finished";

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={attempt.examTitle}>
        {attempt.status === "in_progress" &&
          attempt.examinerId === organization.userId && (
            <Button
              data-variant="solid"
              className="no-underline"
              render={
                <Link to="/attempts/$attemptId" params={{ attemptId }} />
              }
            >
              Devam et
            </Button>
          )}
        {isFinished && organization.isAdmin && (
          <ConfirmButton
            destructive={false}
            title="Sınav yeniden açılsın mı?"
            description={`${attempt.examinerName} puanları yeniden değiştirebilir. Bu işlem kaydedilir.`}
            confirmLabel="Evet, aç"
            disabled={reopen.isPending}
            onConfirm={() => reopen.mutate()}
          >
            Yeniden aç
          </ConfirmButton>
        )}
      </PageHeader>
      <ErrorMessage error={reopen.error} />

      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1">
        <dt>Öğrenci</dt>
        <dd>
          <AppLink
            to="/students/$studentId"
            params={{ studentId: attempt.studentId }}
          >
            {attempt.studentName}
          </AppLink>{" "}
          · {attempt.className}
        </dd>
        <dt>Görevli</dt>
        <dd>{attempt.examinerName}</dd>
        <dt>Durum</dt>
        <dd>{ATTEMPT_STATUS_LABELS[attempt.status]}</dd>
        <dt>Başlangıç</dt>
        <dd>{formatDateTime(attempt.startedAt)}</dd>
        {attempt.finishedAt && (
          <>
            <dt>Bitiş</dt>
            <dd>{formatDateTime(attempt.finishedAt)}</dd>
          </>
        )}
        {attempt.cancelledAt && (
          <>
            <dt>İptal</dt>
            <dd>{formatDateTime(attempt.cancelledAt)}</dd>
          </>
        )}
        {attempt.reopenings.map((reopening) => (
          <div key={reopening.id} className="contents">
            <dt>Yeniden açıldı</dt>
            <dd>
              {formatDateTime(reopening.createdAt)} · {reopening.userName}
            </dd>
          </div>
        ))}
        {isFinished && (
          <>
            <dt className="font-semibold">Toplam</dt>
            <dd className="font-semibold">
              {score(attempt.points, attempt.maxPoints)}
            </dd>
          </>
        )}
      </dl>

      {attempt.sections.map((section) => (
        <section
          key={section.id}
          aria-label={section.title}
          className="flex flex-col gap-4"
        >
          <h2 className="flex flex-wrap gap-2 text-lg font-semibold">
            <span className="grow">{section.title}</span>
            {isFinished && (
              <span>{score(section.points, section.maxPoints)}</span>
            )}
          </h2>
          {section.slots.map((slot, index) => (
            <article
              key={slot.id}
              className="flex flex-col gap-3 border-t border-(--ui-border) pt-3"
            >
              <h3 className="font-medium">
                {index + 1}. {slot.categoryName}
              </h3>
              {slot.draw && <DrawResult draw={slot.draw} />}
              {slot.discardedDraws.map((draw) => (
                <DrawResult key={draw.id} draw={draw} />
              ))}
              {!slot.draw && slot.discardedDraws.length === 0 && (
                <Muted>Soru çekilmedi.</Muted>
              )}
            </article>
          ))}
        </section>
      ))}
    </div>
  );
}

function DrawResult({ draw }: { draw: AttemptDraw }) {
  const isCurrent = draw.status === "open" || draw.status === "scored";
  return (
    <div className="flex flex-col gap-1">
      <p className="flex gap-4">
        <span className="grow whitespace-pre-wrap wrap-anywhere">
          {draw.questionText}
        </span>
        <span className="shrink-0">
          {isCurrent
            ? draw.points === null
              ? "Puanlanmadı"
              : `${formatPoints(draw.points)} / ${formatPoints(draw.maxPoints)}`
            : DRAW_STATUS_LABELS[draw.status]}
        </span>
      </p>
      {isCurrent && draw.criteria.length > 0 && (
        <ul className="text-(--ui-muted-foreground)">
          {draw.criteria.map((criterion) => {
            const mark = draw.marks[criterion.id];
            const label =
              mark === undefined
                ? "işaretlenmedi"
                : markOptions(criterion).find(
                    ({ value }) => value === String(mark),
                  )?.label;
            return (
              <li key={criterion.id} className="wrap-anywhere">
                {criterion.label}: {label}
                {mark !== undefined &&
                  criterion.kind === "count" &&
                  ` / ${criterion.maxCount}`}
              </li>
            );
          })}
        </ul>
      )}
      {draw.note && (
        <p className="whitespace-pre-wrap wrap-anywhere">Not: {draw.note}</p>
      )}
    </div>
  );
}
