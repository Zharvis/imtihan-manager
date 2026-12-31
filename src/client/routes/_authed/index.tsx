import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { parseResponse } from "hono/client";
import { useState } from "react";
import { ExamClassList } from "../../components/exam-class-list.tsx";
import { ErrorMessage } from "../../components/error-message.tsx";
import { ListStatus, Muted, SectionTitle } from "../../components/page.tsx";
import { Details, StudentRow } from "../../components/student-row.tsx";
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
  type ExamStudent,
} from "../../lib/queries.ts";

export const Route = createFileRoute("/_authed/")({
  component: RunExam,
});

const ALL_CLASSES = "all";

function RunExam() {
  const organization = useOrganization();
  const choice = useExamChoice(organization.id, organization.userId);
  const exams = useQuery(examsQuery(organization.id));
  // Admins also get drafts from this list.
  const created = exams.data?.filter((exam) => exam.status === "created");
  // With several, the wrong one could be started, so none is picked for them.
  // Nor is another one if the exam last used is gone.
  const exam =
    created?.find(({ id }) => id === choice.examId) ??
    (choice.examId === null && created?.length === 1 ? created[0] : undefined);

  const { classId, skipped } = choice.stateOf(exam?.id ?? "");
  const examStudents = useQuery({
    ...examStudentsQuery(organization.id, exam?.id ?? ""),
    enabled: exam !== undefined,
  });
  const classes = new Map(
    examStudents.data?.map((student) => [student.classId, student.className]),
  );
  // A class can lose its last student after it was picked.
  const pickedClass = classId && classes.has(classId) ? classId : ALL_CLASSES;
  const students = examStudents.data?.filter(
    (student) =>
      pickedClass === ALL_CLASSES || student.classId === pickedClass,
  );

  return (
    <div data-widest className="flex flex-col gap-4">
      <h1 className="sr-only">Sınav yap</h1>
      <ListStatus
        query={{ ...exams, data: created }}
        empty="Kullanıma açılmış bir sınav yok."
      />
      {exam && (
        <div className="flex flex-wrap items-center gap-2">
          <SectionTitle className="min-w-0 grow wrap-anywhere">
            <bdi>{exam.title}</bdi>
          </SectionTitle>
          <div className="flex min-w-0 flex-wrap gap-2">
            {classes.size > 1 && (
              <Select
                items={[
                  { value: ALL_CLASSES, label: "Tüm sınıflar" },
                  ...Array.from(classes, ([value, label]) => ({ value, label })),
                ]}
                value={pickedClass}
                onValueChange={(value) => {
                  if (!value) return;
                  choice.remember(exam.id, {
                    classId: value === ALL_CLASSES ? null : (value as string),
                  });
                }}
              >
                <SelectTrigger
                  aria-label="Sınıf"
                  className="w-auto min-w-0 gap-2"
                />
                <SelectContent />
              </Select>
            )}
            {created && created.length > 1 && (
              <Select
                items={created.map(({ id, title }) => ({
                  value: id,
                  label: title,
                }))}
                value={exam.id}
                onValueChange={(id) => {
                  if (id && id !== exam.id) choice.remember(id as string);
                }}
              >
                <SelectTrigger
                  aria-label="Sınavı değiştir"
                  className="w-auto min-w-0 gap-2"
                >
                  Sınavı değiştir
                </SelectTrigger>
                <SelectContent />
              </Select>
            )}
          </div>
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
                <Button size="row" onClick={() => choice.remember(id)}>
                  Seç
                  <span className="sr-only"> {title}</span>
                </Button>
              </ListRow>
            ))}
          </List>
        </section>
      )}
      <ErrorMessage error={examStudents.error} />
      <div className="grid gap-y-8 md:grid-cols-[18rem_minmax(0,1fr)] md:grid-rows-[auto_1fr] md:gap-x-8 lg:grid-cols-[25rem_minmax(0,1fr)] lg:gap-x-12">
        {exam && examStudents.isPending && <p>Yükleniyor…</p>}
        {exam && students && (
          <StudentQueue
            // Another class is another queue.
            key={`${exam.id} ${pickedClass}`}
            examId={exam.id}
            students={students}
            skipped={skipped}
            onRemember={(changes) => choice.remember(exam.id, changes)}
          />
        )}
        <OtherAttempts examId={exam?.id} students={students} />
        {organization.isAdmin && <ExamProgress />}
      </div>
    </div>
  );
}

/** The next student, and the others beside them. */
function StudentQueue({
  examId,
  students,
  skipped,
  onRemember,
}: {
  examId: string;
  students: ExamStudent[];
  skipped: string[];
  onRemember: (changes?: { skipped: string[] }) => void;
}) {
  const organization = useOrganization();
  const navigate = Route.useNavigate();
  const attempts = useQuery(attemptsQuery(organization.id, { examId }));
  const start = useOrgMutation((studentId: string) =>
    request(parseResponse(api.attempts.$post({ json: { examId, studentId } }))),
  );
  const [nextAtStart, setNextAtStart] = useState<string>();

  if (!attempts.data) {
    return attempts.error ? (
      <ErrorMessage error={attempts.error} />
    ) : (
      <p>Yükleniyor…</p>
    );
  }
  if (students.length === 0) {
    return <Muted>Bu sınavın sınıflarında öğrenci yok.</Muted>;
  }

  const queue = examQueue(
    students,
    attempts.data,
    skipped,
    organization.userId,
  );
  // The queue moves on before the exam opens. The name shown must not.
  const isStarting = start.isPending || start.isSuccess;
  const next = isStarting
    ? students.find(({ id }) => id === nextAtStart)
    : queue.waiting[0];
  const startExam = (studentId: string) => {
    onRemember();
    setNextAtStart(next?.id);
    start.mutate(studentId, {
      onSuccess: ({ id }) =>
        navigate({ to: "/attempts/$attemptId", params: { attemptId: id } }),
    });
  };

  return (
    <>
      <Card size="large" className="flex flex-col gap-6 self-start">
        <div aria-live="polite" className="flex flex-col gap-1">
          {next ? (
            <>
              <h3 className="text-(--ui-muted-foreground)">Sıradaki öğrenci</h3>
              <p className="text-3xl font-semibold tracking-tight text-balance wrap-anywhere lg:text-4xl">
                <bdi>
                  {next.firstName} {next.lastName}
                </bdi>
              </p>
              <Details items={[next.className, next.studentNumber]} />
            </>
          ) : (
            <h3 className="text-base font-semibold">Bekleyen öğrenci kalmadı</h3>
          )}
          <Muted className="tabular-nums">
            {organization.isAdmin ? "Tamamlanan" : "Tamamladığınız"}:{" "}
            {queue.finishedOnce} / {students.length}
          </Muted>
        </div>
        {next && (
          <div className="flex flex-col gap-3">
            <Button
              variant="solid"
              size="large"
              disabled={isStarting}
              onClick={() => startExam(next.id)}
            >
              Sınavı başlat
            </Button>
            {queue.waiting.length > 1 && (
              <Button
                size="large"
                disabled={isStarting}
                onClick={() =>
                  onRemember({ skipped: skipStudent(skipped, next.id) })
                }
              >
                Sonrakine geç
              </Button>
            )}
          </div>
        )}
        <ErrorMessage error={start.error ?? attempts.error} />
      </Card>
      <ExamClassList
        queue={queue}
        nextId={next?.id}
        skipped={skipped}
        disabled={isStarting}
        onStart={startExam}
        className="md:row-span-2"
      />
    </>
  );
}

/** The user's unfinished attempts that the class list doesn't show. */
function OtherAttempts({
  examId,
  students,
}: {
  examId?: string;
  students?: ExamStudent[];
}) {
  const organization = useOrganization();
  const unfinished = useQuery(
    attemptsQuery(organization.id, { status: "in_progress", mine: true }),
  );
  const isListed = (row: { examId: string; studentId: string }) =>
    row.examId === examId &&
    // Not if the student is archived, or in another class than the one picked.
    (!students || students.some(({ id }) => id === row.studentId));
  const others = unfinished.data?.filter((row) => !isListed(row)) ?? [];

  if (others.length === 0) {
    return unfinished.error && <ErrorMessage error={unfinished.error} />;
  }
  const title = examId
    ? "Yarım kalan diğer sınavlarınız"
    : "Yarım kalan sınavlarınız";
  return (
    <section className="order-last flex flex-col gap-2 md:col-span-2">
      <h3 className="text-base font-semibold">{title}</h3>
      <List label={title}>
        {others.map((attempt) => (
          <StudentRow
            key={attempt.id}
            name={attempt.studentName}
            details={[
              attempt.className,
              attempt.examTitle,
              formatDateTime(attempt.startedAt),
            ]}
          >
            <ButtonLink
              size="row"
              to="/attempts/$attemptId"
              params={{ attemptId: attempt.id }}
            >
              Devam et
              <span className="sr-only"> {attempt.studentName}</span>
            </ButtonLink>
          </StudentRow>
        ))}
      </List>
    </section>
  );
}

function ExamProgress() {
  const organization = useOrganization();
  const progress = useQuery(examProgressQuery(organization.id));
  if (!progress.data?.length) {
    return progress.error && <ErrorMessage error={progress.error} />;
  }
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
