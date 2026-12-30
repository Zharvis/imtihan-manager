import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { parseResponse } from "hono/client";
import { ExamClassList } from "../../components/exam-class-list.tsx";
import { ErrorMessage } from "../../components/error-message.tsx";
import { ListStatus, Muted, SectionTitle } from "../../components/page.tsx";
import { Button, ButtonLink } from "../../components/ui/button.tsx";
import { Card } from "../../components/ui/card.tsx";
import { List, ListRow } from "../../components/ui/list.tsx";
import { Progress } from "../../components/ui/progress.tsx";
import {
  Select,
  SelectContent,
  SelectTrigger,
} from "../../components/ui/select.tsx";
import { api, request } from "../../lib/api.ts";
import { useExamChoice } from "../../lib/exam-choice.ts";
import { examQueue, skipStudent } from "../../lib/exam-queue.ts";
import { formatDateTime } from "../../lib/format.ts";
import { useOrganization, useOrgMutation } from "../../lib/organization.ts";
import {
  attemptsQuery,
  examProgressQuery,
  examsQuery,
  examStudentsQuery,
} from "../../lib/queries.ts";

export const Route = createFileRoute("/_authed/")({
  component: RunExam,
});

function RunExam() {
  const organization = useOrganization();
  const [choice, saveChoice] = useExamChoice(
    organization.id,
    organization.userId,
  );
  const exams = useQuery(examsQuery(organization.id));
  // Admins also get drafts from this list.
  const created = exams.data?.filter((exam) => exam.status === "created");
  // With several, the wrong one could be started, so none is picked for them.
  const exam =
    created?.find(({ id }) => id === choice.examId) ??
    (created?.length === 1 ? created[0] : undefined);
  const pick = (examId: string) => saveChoice({ examId, skipped: [] });

  return (
    <div data-wide className="flex flex-col gap-4">
      <h1 className="sr-only">Sınav yap</h1>
      <ListStatus
        query={{ ...exams, data: created }}
        empty="Kullanıma açılmış bir sınav yok."
      />
      {exam && (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <SectionTitle className="min-w-0 wrap-anywhere">
            <bdi>{exam.title}</bdi>
          </SectionTitle>
          {created && created.length > 1 && (
            <Select
              items={created.map(({ id, title }) => ({
                value: id,
                label: title,
              }))}
              value={exam.id}
              onValueChange={(id) => {
                if (id && id !== exam.id) pick(id as string);
              }}
            >
              <SelectTrigger
                aria-label="Sınavı değiştir"
                className="w-auto min-w-0 gap-2 font-medium"
              >
                Sınavı değiştir
              </SelectTrigger>
              <SelectContent />
            </Select>
          )}
        </div>
      )}
      {!exam && created && created.length > 0 && (
        <section className="flex flex-col gap-3 pb-4">
          <SectionTitle>Hangi sınavı yapıyorsunuz?</SectionTitle>
          <List label="Sınavlar">
            {created.map(({ id, title }) => (
              <ListRow key={id}>
                <bdi className="min-w-0 flex-1 font-medium wrap-anywhere">
                  {title}
                </bdi>
                <Button size="row" onClick={() => pick(id)}>
                  Seç
                  <span className="sr-only"> {title}</span>
                </Button>
              </ListRow>
            ))}
          </List>
        </section>
      )}
      <div className="grid gap-y-8 md:grid-rows-[auto_1fr] md:grid-cols-[18rem_minmax(0,1fr)] md:gap-x-8 lg:grid-cols-[25rem_minmax(0,1fr)] lg:gap-x-12">
        {exam && (
          <ExamDay
            key={exam.id}
            examId={exam.id}
            skipped={choice.examId === exam.id ? choice.skipped : []}
            onSkip={(skipped) => saveChoice({ examId: exam.id, skipped })}
          />
        )}
        <OtherAttempts examId={exam?.id} />
        {organization.isAdmin && <ExamProgress />}
      </div>
    </div>
  );
}

/** The next student, and the rest of the class. */
function ExamDay({
  examId,
  skipped,
  onSkip,
}: {
  examId: string;
  skipped: string[];
  onSkip: (skipped: string[]) => void;
}) {
  const organization = useOrganization();
  const navigate = Route.useNavigate();
  const students = useQuery(examStudentsQuery(organization.id, examId));
  const attempts = useQuery(attemptsQuery(organization.id, { examId }));
  const start = useOrgMutation((studentId: string) =>
    request(parseResponse(api.attempts.$post({ json: { examId, studentId } }))),
  );

  const error = students.error ?? attempts.error;
  if (error) return <ErrorMessage error={error} />;
  if (!students.data || !attempts.data) return <p>Yükleniyor…</p>;
  if (students.data.length === 0) {
    return <Muted>Bu sınavın sınıflarında öğrenci yok.</Muted>;
  }

  const queue = examQueue(
    students.data,
    attempts.data,
    skipped,
    organization.userId,
  );
  const next = queue.waiting[0];
  const count = `${queue.finishedOnce} / ${students.data.length}`;
  const startExam = (studentId: string) => {
    // Remembers the exam too, also where it was the only one.
    onSkip(skipped);
    start.mutate(studentId, {
      onSuccess: ({ id }) =>
        navigate({ to: "/attempts/$attemptId", params: { attemptId: id } }),
    });
  };

  return (
    <>
      <Card className="flex flex-col gap-6 self-start p-5 sm:p-6 lg:p-8">
        <div aria-live="polite" className="flex flex-col gap-1">
          {next ? (
            <>
              <h3 className="text-(--ui-muted-foreground)">Sıradaki öğrenci</h3>
              <p className="text-3xl font-semibold tracking-tight text-balance wrap-anywhere lg:text-4xl">
                <bdi>
                  {next.firstName} {next.lastName}
                </bdi>
              </p>
              <Muted>
                <bdi>{next.className}</bdi>
                {next.studentNumber && (
                  <>
                    {" "}
                    · <bdi>{next.studentNumber}</bdi>
                  </>
                )}
              </Muted>
            </>
          ) : (
            <h3 className="text-2xl font-semibold tracking-tight">
              Bekleyen öğrenci kalmadı
            </h3>
          )}
          <Muted className="tabular-nums">
            {organization.isAdmin ? "Tamamlanan" : "Tamamladığınız"}: {count}
          </Muted>
        </div>
        {next && (
          <div className="flex flex-col gap-3">
            <Button
              variant="solid"
              size="large"
              disabled={start.isPending}
              onClick={() => startExam(next.id)}
            >
              Sınavı başlat
            </Button>
            {queue.waiting.length > 1 && (
              <Button
                size="large"
                disabled={start.isPending}
                onClick={() => onSkip(skipStudent(skipped, next.id))}
              >
                Sonrakine geç
              </Button>
            )}
          </div>
        )}
        <ErrorMessage error={start.error} />
      </Card>
      <ExamClassList
        queue={queue}
        skipped={skipped}
        disabled={start.isPending}
        onStart={startExam}
        className="md:row-span-2"
      />
    </>
  );
}

/** The user's unfinished attempts that the class list doesn't show. */
function OtherAttempts({ examId }: { examId?: string }) {
  const organization = useOrganization();
  const unfinished = useQuery(
    attemptsQuery(organization.id, { status: "in_progress", mine: true }),
  );
  const students = useQuery({
    ...examStudentsQuery(organization.id, examId ?? ""),
    enabled: examId !== undefined,
  });
  const isListed = (row: { examId: string; studentId: string }) =>
    row.examId === examId &&
    // An archived student has left the class list.
    (!students.data || students.data.some(({ id }) => id === row.studentId));
  const others = unfinished.data?.filter((row) => !isListed(row)) ?? [];

  if (unfinished.error) return <ErrorMessage error={unfinished.error} />;
  if (others.length === 0) return null;
  const title = examId
    ? "Yarım kalan diğer sınavlarınız"
    : "Yarım kalan sınavlarınız";
  return (
    <section className="order-last flex flex-col gap-2 md:col-span-2">
      <h3 className="text-base font-semibold">{title}</h3>
      <List label={title}>
        {others.map((attempt) => (
          <ListRow key={attempt.id}>
            <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-4 wrap-anywhere">
              <bdi className="font-medium">{attempt.studentName}</bdi>{" "}
              <Muted>
                <bdi>{attempt.className}</bdi> · <bdi>{attempt.examTitle}</bdi>{" "}
                · {formatDateTime(attempt.startedAt)}
              </Muted>
            </span>
            <ButtonLink
              size="row"
              to="/attempts/$attemptId"
              params={{ attemptId: attempt.id }}
            >
              Devam et
              <span className="sr-only"> {attempt.studentName}</span>
            </ButtonLink>
          </ListRow>
        ))}
      </List>
    </section>
  );
}

function ExamProgress() {
  const organization = useOrganization();
  const progress = useQuery(examProgressQuery(organization.id));
  if (progress.error) return <ErrorMessage error={progress.error} />;
  if (!progress.data?.length) return null;
  return (
    <section className="flex flex-col gap-4 self-start md:col-start-1">
      <h3 className="text-base font-semibold">Sınavların durumu</h3>
      <ul className="flex flex-col gap-4">
        {progress.data.map(({ id, title, finished, students }) => (
          <li key={id}>
            <Progress label={title} value={finished} total={students} />
          </li>
        ))}
      </ul>
    </section>
  );
}
