import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { parseResponse } from "hono/client";
import { fillNumber } from "../../../shared/number-question.ts";
import { percentage } from "../../../shared/scoring.ts";
import { AttemptBadge } from "../../components/attempt-badge.tsx";
import { ConfirmButton } from "../../components/confirm-button.tsx";
import { ErrorMessage } from "../../components/error-message.tsx";
import { Muted, PageHeader, SectionTitle, WrittenText } from "../../components/page.tsx";
import { SetTitle } from "../../components/set-title.tsx";
import { Button, ButtonLink } from "../../components/ui/button.tsx";
import { Badge } from "../../components/ui/status.tsx";
import { api, request } from "../../lib/api.ts";
import {
  formatDateTime,
  formatPercent,
  formatPoints,
} from "../../lib/format.ts";
import {
  DRAW_STATUS_LABELS,
  markOptions,
} from "../../lib/labels.ts";
import { useOrganization, useOrgMutation } from "../../lib/organization.ts";
import { attemptQuery, type AttemptDraw } from "../../lib/queries.ts";
import { AppLink } from "../../components/ui/app-link.tsx";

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
  const takeOver = useOrgMutation(() =>
    request(
      parseResponse(
        api.attempts[":id"]["take-over"].$post({ param: { id: attemptId } }),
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
            <ButtonLink
              variant="solid"
              to="/attempts/$attemptId" params={{ attemptId }} 
            >
              Devam et
            </ButtonLink>
          )}
        <Button onClick={() => window.print()}>Yazdır</Button>
        {attempt.status === "in_progress" &&
          organization.isAdmin &&
          attempt.examinerId !== organization.userId && (
            <ConfirmButton
              destructive={false}
              title="Sınav devralınsın mı?"
              description={`Sınavı artık siz sürdürürsünüz. ${attempt.examinerName} puan veremez; yönetici değilse sınavı da göremez. Bu işlem kaydedilir.`}
              confirmLabel="Evet, devral"
              disabled={takeOver.isPending}
              onConfirm={() => takeOver.mutate()}
            >
              Devral
            </ConfirmButton>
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
      <ErrorMessage error={reopen.error ?? takeOver.error} />

      <dl className="grid grid-cols-[auto_1fr] items-baseline gap-x-6 gap-y-1">
        <dt className="text-(--ui-muted-foreground)">Öğrenci</dt>
        <dd>
          <AppLink
            to="/students/$studentId"
            params={{ studentId: attempt.studentId }}
          >
            <bdi>{attempt.studentName}</bdi>
          </AppLink>{" "}
          · <bdi>{attempt.className}</bdi>
        </dd>
        <dt className="text-(--ui-muted-foreground)">Görevli</dt>
        <dd>
          <bdi>{attempt.examinerName}</bdi>
        </dd>
        <dt className="text-(--ui-muted-foreground)">Durum</dt>
        <dd>
          <AttemptBadge status={attempt.status} />
        </dd>
        <dt className="text-(--ui-muted-foreground)">Başlangıç</dt>
        <dd className="tabular-nums">{formatDateTime(attempt.startedAt)}</dd>
        {attempt.finishedAt && (
          <>
            <dt className="text-(--ui-muted-foreground)">Bitiş</dt>
            <dd className="tabular-nums">{formatDateTime(attempt.finishedAt)}</dd>
          </>
        )}
        {attempt.cancelledAt && (
          <>
            <dt className="text-(--ui-muted-foreground)">İptal</dt>
            <dd className="tabular-nums">{formatDateTime(attempt.cancelledAt)}</dd>
          </>
        )}
        {attempt.reopenings.map((reopening) => (
          <div key={reopening.id} className="contents">
            <dt className="text-(--ui-muted-foreground)">Yeniden açıldı</dt>
            <dd className="tabular-nums">
              {formatDateTime(reopening.createdAt)} · <bdi>{reopening.userName}</bdi>
            </dd>
          </div>
        ))}
        {attempt.takeovers.map((takeover) => (
          <div key={takeover.id} className="contents">
            <dt className="text-(--ui-muted-foreground)">Devralındı</dt>
            <dd className="tabular-nums">
              {formatDateTime(takeover.createdAt)} · <bdi>{takeover.userName}</bdi>{" "}
              (önceki görevli: <bdi>{takeover.previousExaminerName}</bdi>)
            </dd>
          </div>
        ))}
        {isFinished && (
          <>
            <dt className="font-semibold">Toplam</dt>
            <dd className="text-lg font-bold tabular-nums">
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
          <SectionTitle className="flex flex-wrap gap-2">
            <span className="grow">
              <bdi>{section.title}</bdi>
            </span>
            {isFinished && (
              <span className="tabular-nums">{score(section.points, section.maxPoints)}</span>
            )}
          </SectionTitle>
          {section.slots.map((slot, index) => (
            <article
              key={slot.id}
              className="flex flex-col gap-3 break-inside-avoid border-t border-(--ui-border) pt-3"
            >
              <h3 className="text-sm font-semibold">
                {index + 1}. soru{" "}
                <Muted className="font-normal">
                  ·{" "}
                  {/* Not formatPointRange, because print leaves out the minimum. */}
                  {slot.minPoints > 0 && (
                    <span className="print:hidden">
                      {formatPoints(slot.minPoints)}–
                    </span>
                  )}
                  {formatPoints(slot.maxPoints)} puan
                </Muted>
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
      <div className="flex gap-4">
        <div className="min-w-0 grow">
          <SetTitle draw={draw} />
          <WrittenText>{fillNumber(draw.questionText, draw)}</WrittenText>
          {draw.replacedNumbers.length > 0 && (
            <Muted className="tabular-nums">
              Değiştirilen sayılar: {draw.replacedNumbers.join(", ")}
            </Muted>
          )}
        </div>
        <span className="ml-auto shrink-0 tabular-nums">
          {!isCurrent ? (
            <Badge>{DRAW_STATUS_LABELS[draw.status]}</Badge>
          ) : draw.points === null ? (
            <Badge status="warning">Puanlanmadı</Badge>
          ) : (
            `${formatPoints(draw.points)} / ${formatPoints(draw.maxPoints)}`
          )}
        </span>
      </div>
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
                <bdi>{criterion.label}</bdi>: {label}
                {mark !== undefined &&
                  criterion.kind === "count" &&
                  ` / ${criterion.maxCount}`}
              </li>
            );
          })}
        </ul>
      )}
      {draw.note && (
        <p className="max-w-prose whitespace-pre-wrap wrap-anywhere">
          Not: <bdi>{draw.note}</bdi>
        </p>
      )}
    </div>
  );
}
