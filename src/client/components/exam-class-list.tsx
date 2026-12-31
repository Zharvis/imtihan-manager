import { useState, type ReactNode } from "react";
import type { ExamAttempt, examQueue } from "../lib/exam-queue.ts";
import { formatDateTime, includesText } from "../lib/format.ts";
import { useOrganization } from "../lib/organization.ts";
import { Muted } from "./page.tsx";
import { StudentRow } from "./student-row.tsx";
import { Button, ButtonLink } from "./ui/button.tsx";
import { cn } from "./ui/cn.ts";
import { SearchIcon } from "./ui/icons.tsx";
import { Input } from "./ui/input.tsx";
import { List } from "./ui/list.tsx";
import { Tabs, TabsList, TabsPanel, TabsTab } from "./ui/tabs.tsx";

interface Student {
  id: string;
  firstName: string;
  lastName: string;
  className: string;
  studentNumber: string | null;
}

interface Attempt extends ExamAttempt {
  id: string;
  examinerName: string;
  startedAt: string;
}

const nameOf = (student: Student) => `${student.firstName} ${student.lastName}`;

const detailsOf = (student: Student) => [
  student.className,
  student.studentNumber,
];

/** Everyone but the next student, in tabs by what is left to do. */
export function ExamClassList({
  queue,
  nextId,
  skipped,
  disabled,
  onStart,
  className,
}: {
  queue: ReturnType<typeof examQueue<Student, Attempt>>;
  nextId: string | undefined;
  skipped: string[];
  disabled: boolean;
  onStart: (studentId: string) => void;
  className?: string;
}) {
  const { userId, isAdmin } = useOrganization();
  const [search, setSearch] = useState("");
  const isSearching = search.trim() !== "";
  const matches = (student: Student) =>
    includesText(
      `${nameOf(student)} ${student.className} ${student.studentNumber ?? ""}`,
      search,
    );
  // The next student has a panel of their own, but a search should find them.
  const waiting = queue.waiting.filter(
    (student) => (isSearching || student.id !== nextId) && matches(student),
  );
  const open = queue.open.filter(({ student }) => matches(student));
  const finished = queue.finished.filter(({ student }) => matches(student));

  return (
    <Tabs
      defaultValue="waiting"
      className={cn("flex min-w-0 flex-col gap-0", className)}
    >
      <div className="flex flex-col xl:flex-row xl:items-stretch">
        <TabsList aria-label="Öğrenciler" className="xl:grow">
          <TabsTab value="waiting">Bekleyenler {waiting.length}</TabsTab>
          <TabsTab value="open">Devam edenler {open.length}</TabsTab>
          <TabsTab value="finished">Tamamlananlar {finished.length}</TabsTab>
        </TabsList>
        <div className="border-b border-(--ui-border) py-3 xl:flex xl:w-52 xl:items-center xl:py-0">
          <div className="relative grow">
            <span className="pointer-events-none absolute inset-y-0 start-2.5 flex items-center text-(--ui-muted-foreground)">
              <SearchIcon />
            </span>
            <Input
              type="search"
              aria-label="Öğrenci ara"
              placeholder="Öğrenci ara"
              className="ps-8"
              value={search}
              onChange={(event) => setSearch(event.currentTarget.value)}
            />
          </div>
        </div>
      </div>
      <Panel
        value="waiting"
        label="Bekleyenler"
        empty={isSearching ? "Öğrenci bulunamadı." : "Bekleyen başka öğrenci yok."}
      >
        {waiting.map((student) => (
          <StudentRow
            key={student.id}
            name={nameOf(student)}
            details={[
              ...detailsOf(student),
              skipped.includes(student.id) && "Ertelendi",
            ]}
          >
            <Button
              size="row"
              disabled={disabled}
              onClick={() => onStart(student.id)}
            >
              Başlat
              <span className="sr-only"> {nameOf(student)}</span>
            </Button>
          </StudentRow>
        ))}
      </Panel>
      <Panel
        value="open"
        label="Devam edenler"
        empty={isSearching ? "Öğrenci bulunamadı." : "Yarım kalan sınav yok."}
      >
        {open.map(({ student, attempt }) => {
          const isOwn = attempt.examinerId === userId;
          return (
            <StudentRow
              key={attempt.id}
              name={nameOf(student)}
              details={[
                ...detailsOf(student),
                formatDateTime(attempt.startedAt),
                !isOwn && attempt.examinerName,
              ]}
            >
              {isOwn ? (
                <ButtonLink
                  size="row"
                  to="/attempts/$attemptId"
                  params={{ attemptId: attempt.id }}
                >
                  Devam et
                  <span className="sr-only"> {nameOf(student)}</span>
                </ButtonLink>
              ) : (
                <>
                  <Button
                    size="row"
                    disabled={disabled}
                    onClick={() => onStart(student.id)}
                  >
                    Yeni sınav başlat
                    <span className="sr-only"> {nameOf(student)}</span>
                  </Button>
                  <ResultLink student={student} attemptId={attempt.id}>
                    Görüntüle
                  </ResultLink>
                </>
              )}
            </StudentRow>
          );
        })}
      </Panel>
      <Panel
        value="finished"
        label="Tamamlananlar"
        empty={isSearching ? "Öğrenci bulunamadı." : "Henüz tamamlanan sınav yok."}
      >
        {finished.map(({ student, attempt }) => (
          <StudentRow
            key={student.id}
            name={nameOf(student)}
            details={detailsOf(student)}
          >
            <Button
              size="row"
              disabled={disabled}
              onClick={() => onStart(student.id)}
            >
              Tekrar sınav yap
              <span className="sr-only"> {nameOf(student)}</span>
            </Button>
            <ResultLink student={student} attemptId={attempt.id}>
              Sonuç
            </ResultLink>
          </StudentRow>
        ))}
      </Panel>
      {!isAdmin && (
        <Muted className="pt-3">
          Başka görevlilerin yaptığı sınavlar burada görünmez.
        </Muted>
      )}
    </Tabs>
  );
}

function Panel({
  value,
  label,
  empty,
  children,
}: {
  value: string;
  label: string;
  empty: string;
  children: ReactNode[];
}) {
  return (
    <TabsPanel value={value} className="pt-0">
      {children.length > 0 ? (
        <List label={label} flush>{children}</List>
      ) : (
        <p className="py-4 text-(--ui-muted-foreground)">{empty}</p>
      )}
    </TabsPanel>
  );
}

function ResultLink({
  student,
  attemptId,
  children,
}: {
  student: Student;
  attemptId: string;
  children: ReactNode;
}) {
  return (
    <ButtonLink size="row" to="/results/$attemptId" params={{ attemptId }}>
      {children}
      <span className="sr-only"> {nameOf(student)}</span>
    </ButtonLink>
  );
}
