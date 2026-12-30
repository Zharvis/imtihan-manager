import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { parseResponse } from "hono/client";
import { useState } from "react";
import { ErrorMessage } from "../../components/error-message.tsx";
import { SearchSelectField, SelectField } from "../../components/fields.tsx";
import { ListStatus, Muted, PageHeader, SectionTitle } from "../../components/page.tsx";
import { Button, ButtonLink } from "../../components/ui/button.tsx";
import { List, ListRow } from "../../components/ui/list.tsx";
import { api, request } from "../../lib/api.ts";
import { formatDateTime, joinNames } from "../../lib/format.ts";
import { useOrganization, useOrgMutation } from "../../lib/organization.ts";
import {
  attemptsQuery,
  examsQuery,
  examStudentsQuery,
} from "../../lib/queries.ts";

export const Route = createFileRoute("/_authed/")({
  component: RunExam,
});

function RunExam() {
  const organization = useOrganization();
  const unfinished = useQuery(
    attemptsQuery(organization.id, { status: "in_progress", mine: true }),
  );

  return (
    <div className="flex flex-col gap-8">
      <PageHeader title="Sınav yap" />
      <StartForm />
      <section className="flex flex-col gap-3">
        <SectionTitle>Devam eden sınavlarım</SectionTitle>
        <ListStatus query={unfinished} empty="Yarım kalan sınavınız yok." />
        {unfinished.data && unfinished.data.length > 0 && (
          <List label="Devam eden sınavlarım">
            {unfinished.data.map((attempt) => (
              <ListRow key={attempt.id}>
                <span className="grow wrap-anywhere">
                  <bdi>{attempt.studentName}</bdi>{" "}
                  <Muted>
                    <bdi>{attempt.className}</bdi> ·{" "}
                    <bdi>{attempt.examTitle}</bdi> ·{" "}
                    {formatDateTime(attempt.startedAt)}
                  </Muted>
                </span>
                <ButtonLink
                  to="/attempts/$attemptId"
                  params={{ attemptId: attempt.id }}
                >
                  Devam et
                  <span className="sr-only"> {attempt.studentName}</span>
                </ButtonLink>
              </ListRow>
            ))}
          </List>
        )}
      </section>
    </div>
  );
}

function StartForm() {
  const organization = useOrganization();
  const navigate = Route.useNavigate();
  const [examId, setExamId] = useState<string | null>(null);
  const [studentId, setStudentId] = useState<string | null>(null);
  const exams = useQuery(examsQuery(organization.id));
  const students = useQuery({
    ...examStudentsQuery(organization.id, examId ?? ""),
    enabled: examId !== null,
  });
  const start = useOrgMutation((json: { examId: string; studentId: string }) =>
    request(parseResponse(api.attempts.$post({ json }))),
  );

  // Admins also get drafts from this list.
  const created = exams.data?.filter((exam) => exam.status === "created");
  const studentOptions = (students.data ?? []).map((student) => ({
    value: student.id,
    label: joinNames(
      [
        `${student.firstName} ${student.lastName}`,
        student.className,
        ...(student.studentNumber ? [student.studentNumber] : []),
      ],
      " · ",
    ),
  }));

  return (
    <form
      className="flex max-w-md flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (!examId || !studentId) return;
        start.mutate(
          { examId, studentId },
          {
            onSuccess: ({ id }) =>
              navigate({
                to: "/attempts/$attemptId",
                params: { attemptId: id },
              }),
          },
        );
      }}
    >
      <ListStatus
        query={{ ...exams, data: created }}
        empty="Kullanıma açılmış bir sınav yok."
      />
      <SelectField
        label="Sınav"
        items={(created ?? []).map(({ id, title }) => ({
          value: id,
          label: title,
        }))}
        value={examId}
        onValueChange={(id) => {
          setExamId(id);
          setStudentId(null);
        }}
        required
      />
      <SearchSelectField
        label="Öğrenci"
        searchLabel="Öğrenci ara"
        empty="Öğrenci bulunamadı."
        items={studentOptions}
        value={studentId}
        onValueChange={setStudentId}
        placeholder={examId ? "Seçin" : "Önce sınavı seçin"}
        disabled={!students.data}
        required
      />
      {students.data?.length === 0 && (
        <Muted>Bu sınavın sınıflarında öğrenci yok.</Muted>
      )}
      <ErrorMessage error={students.error ?? start.error} />
      <Button
        type="submit"
        variant="solid"
        className="self-start"
        disabled={!examId || !studentId || start.isPending}
      >
        Sınavı başlat
      </Button>
    </form>
  );
}
