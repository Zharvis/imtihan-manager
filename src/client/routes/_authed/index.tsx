import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Button } from "@ui-sdk/react/button";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import {
  Select,
  SelectContent,
  SelectEmpty,
  SelectInput,
  SelectItem,
  SelectList,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/react/select";
import { parseResponse } from "hono/client";
import { useState } from "react";
import { ErrorMessage } from "../../components/error-message.tsx";
import { SelectField } from "../../components/fields.tsx";
import {
  List,
  ListRow,
  ListStatus,
  Muted,
  PageHeader,
} from "../../components/page.tsx";
import { api, request } from "../../lib/api.ts";
import { formatDateTime } from "../../lib/format.ts";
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
        <h2 className="text-lg font-semibold">Devam eden sınavlarım</h2>
        <ListStatus query={unfinished} empty="Yarım kalan sınavınız yok." />
        {unfinished.data && unfinished.data.length > 0 && (
          <List label="Devam eden sınavlarım">
            {unfinished.data.map((attempt) => (
              <ListRow key={attempt.id}>
                <span className="grow wrap-anywhere">
                  {attempt.studentName}{" "}
                  <Muted>
                    {attempt.className} · {attempt.examTitle} ·{" "}
                    {formatDateTime(attempt.startedAt)}
                  </Muted>
                </span>
                <Button
                  className="no-underline"
                  render={
                    <Link
                      to="/attempts/$attemptId"
                      params={{ attemptId: attempt.id }}
                    />
                  }
                >
                  Devam et
                  <span className="sr-only"> {attempt.studentName}</span>
                </Button>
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
    label: [
      `${student.firstName} ${student.lastName}`,
      student.className,
      student.studentNumber,
    ]
      .filter(Boolean)
      .join(" · "),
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
      <Field>
        <FieldLabel>Öğrenci</FieldLabel>
        <Select
          value={studentId}
          onValueChange={(id) => setStudentId(id as string | null)}
          itemToLabel={(id) =>
            studentOptions.find(({ value }) => value === id)?.label ?? ""
          }
          placeholder={examId ? "Seçin" : "Önce sınavı seçin"}
          announcement={(change) =>
            change.type === "results" ? `${change.count} sonuç` : null
          }
          disabled={!students.data}
          required
        >
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectInput
              aria-label="Öğrenci ara"
              placeholder="Öğrenci ara…"
              className="mb-1 h-8 w-full rounded-(--ui-radius) border border-(--ui-input) bg-(--ui-background) px-2 outline-offset-0 focus-visible:outline-2 focus-visible:outline-(--ui-ring)"
            />
            <SelectEmpty>Öğrenci bulunamadı.</SelectEmpty>
            <SelectList>
              {studentOptions.map(({ value, label }) => (
                <SelectItem key={value} value={value} label={label}>
                  {label}
                </SelectItem>
              ))}
            </SelectList>
          </SelectContent>
        </Select>
      </Field>
      {students.data?.length === 0 && (
        <Muted>Bu sınavın sınıflarında öğrenci yok.</Muted>
      )}
      <ErrorMessage error={students.error ?? start.error} />
      <Button
        type="submit"
        data-variant="solid"
        className="self-start"
        disabled={!examId || !studentId || start.isPending}
        focusableWhenDisabled
      >
        Sınavı başlat
      </Button>
    </form>
  );
}
