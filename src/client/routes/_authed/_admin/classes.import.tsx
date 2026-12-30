import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { parseResponse } from "hono/client";
import { useMemo, useState } from "react";
import { z } from "zod";
import { nameKey } from "../../../../shared/names.ts";
import {
  MAX_BULK_STUDENTS,
  type BulkStudentsInput,
} from "../../../../shared/schemas/student.ts";
import { ErrorMessage } from "../../../components/error-message.tsx";
import { SelectField, TextareaField } from "../../../components/fields.tsx";
import { Muted, PageHeader } from "../../../components/page.tsx";
import { ColumnsCard, SourceFields } from "../../../components/source-fields.tsx";
import { AppLink } from "../../../components/ui/app-link.tsx";
import { Button } from "../../../components/ui/button.tsx";
import { Message } from "../../../components/ui/status.tsx";
import { Table, TableCell } from "../../../components/ui/table.tsx";
import { api, request } from "../../../lib/api.ts";
import { joinNames } from "../../../lib/format.ts";
import { useOrganization, useOrgMutation } from "../../../lib/organization.ts";
import { classesQuery } from "../../../lib/queries.ts";
import { countColumns, usableChoices } from "../../../lib/question-rows.ts";
import {
  columnItems,
  SAVED_LABELS,
  STUDENT_PART_LABELS,
} from "../../../lib/source-columns.ts";
import {
  guessStudentSources,
  looksLikeStudentHeader,
  readStudents,
  readStudentTable,
  STUDENT_PARTS,
  type StudentSources,
} from "../../../lib/student-rows.ts";

export const Route = createFileRoute("/_authed/_admin/classes/import")({
  validateSearch: z.object({
    class: z.uuid().optional().catch(undefined),
  }),
  component: ImportStudents,
});

const FROM_LIST = "list";

function ImportStudents() {
  const { class: classId } = Route.useSearch();
  const navigate = Route.useNavigate();
  const organization = useOrganization();
  const classes = useQuery(classesQuery(organization.id));
  const [text, setText] = useState("");
  const [headerChoice, setHeaderChoice] = useState<boolean | null>(null);
  const [choices, setChoices] = useState<Partial<StudentSources>>({});
  const table = useMemo(() => readStudentTable(text), [text]);
  const hasHeader = headerChoice ?? looksLikeStudentHeader(table);
  const sources = useMemo(
    (): StudentSources => ({
      ...guessStudentSources(table, hasHeader),
      ...usableChoices(choices, countColumns(table)),
    }),
    [table, hasHeader, choices],
  );
  const rows = useMemo(
    () =>
      readStudents(table, sources, {
        hasHeader,
        needsClass: classId === undefined,
      }),
    [table, sources, hasHeader, classId],
  );
  const columns = columnItems(table);
  const save = useOrgMutation((json: BulkStudentsInput) =>
    request(parseResponse(api.students.bulk.$post({ json }))),
  );

  const selected = classes.data?.find(({ id }) => id === classId);
  const known = new Set(classes.data?.map(({ name }) => nameKey(name)));
  const newClasses = new Map(
    rows
      .filter(({ className }) => className && !known.has(nameKey(className)))
      .map(({ className }) => [nameKey(className), className]),
  );
  const problems = rows.filter(({ problem }) => problem);
  const tooMany = rows.length > MAX_BULK_STUDENTS;

  return (
    <div className="flex flex-col gap-6">
      {selected ? (
        <AppLink to="/classes/$classId" params={{ classId: selected.id }}>
          {selected.name}
        </AppLink>
      ) : (
        <AppLink to="/classes">Tüm sınıflar</AppLink>
      )}
      <PageHeader title="Toplu öğrenci ekle" />
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          save.mutate(
            {
              classId,
              students: rows.map(
                ({ row: _row, problem: _problem, ...student }) => student,
              ),
            },
            {
              onSuccess: () => {
                setText("");
                setHeaderChoice(null);
              },
            },
          );
        }}
      >
        <SelectField
          label="Eklenecek sınıf"
          items={[
            { value: FROM_LIST, label: "Listedeki sınıf sütununu kullan" },
            ...(classes.data ?? []).map(({ id, name }) => ({
              value: id,
              label: name,
            })),
          ]}
          value={classId ?? FROM_LIST}
          disabled={save.isPending}
          onValueChange={(value) =>
            navigate({
              search: {
                class: !value || value === FROM_LIST ? undefined : value,
              },
              replace: true,
            })
          }
        />
        <TextareaField
          label="Öğrenci listesi"
          description="Excel ya da Google E-Tablolar’dan satırları kopyalayıp yapıştırın. Başlık satırı yoksa sütunlar ad, soyad, sınıf, numara (isteğe bağlı) sırasıyla okunur; sıra farklıysa aşağıda değiştirebilirsiniz. Numarası olmayan öğrencilere 4 karakterlik bir numara verilir. Elle yazarken sütunları virgülle ayırın."
          rows={8}
          value={text}
          readOnly={save.isPending}
          onValueChange={(value) => {
            setText(value);
            if (!value.trim()) setHeaderChoice(null);
            if (!save.isPending) save.reset();
          }}
        />
        {table.length > 0 && (
          <ColumnsCard
            hasHeader={hasHeader}
            disabled={save.isPending}
            onHeaderChange={(checked) => {
              save.reset();
              setHeaderChoice(checked);
            }}
          >
            {STUDENT_PARTS.map((part) => (
              <SourceFields
                key={part}
                label={STUDENT_PART_LABELS[part]}
                required={part === "firstName"}
                noneLabel={
                  part === "lastName" ? "Ad ile aynı sütunda" : undefined
                }
                source={sources[part]}
                columns={columns}
                valueLabel={
                  part === "className" ? "Tüm öğrencilerin sınıfı" : undefined
                }
                saved={
                  part === "className"
                    ? {
                        label: SAVED_LABELS.className,
                        names: (classes.data ?? []).map(({ name }) => name),
                      }
                    : undefined
                }
                disabled={save.isPending}
                onChange={(source) => {
                  save.reset();
                  setChoices({ ...choices, [part]: source });
                }}
              />
            ))}
          </ColumnsCard>
        )}
        {tooMany && (
          <Message status="danger" role="alert">
            Bir seferde en çok {MAX_BULK_STUDENTS} öğrenci eklenebilir. Listede{" "}
            {rows.length} öğrenci var; listeyi bölün.
          </Message>
        )}
        {problems.length > 0 && (
          <Message status="warning" role="status">
            Eklemeden önce şu satırları ya da sütun seçimini düzeltin:{" "}
            {problems
              .slice(0, 10)
              .map(({ row, problem }) => `${row}. satır (${problem})`)
              .join(", ")}
            {problems.length > 10 && ` ve ${problems.length - 10} satır daha`}.
          </Message>
        )}
        {classes.data && newClasses.size > 0 && (
          <Message status="info" role="status">
            Şu sınıflar yeni oluşturulacak: {joinNames([...newClasses.values()], ", ")}.
          </Message>
        )}
        <ErrorMessage error={classes.error ?? save.error} />
        {save.data && (
          <Message status="success" role="status">
            {save.data.added} öğrenci eklendi.
            {save.data.createdClasses.length > 0 &&
              ` Oluşturulan sınıflar: ${joinNames(save.data.createdClasses, ", ")}.`}
            {save.data.skipped.length > 0 &&
              ` Zaten kayıtlı olduğu için atlananlar: ${joinNames(save.data.skipped, ", ")}.`}
          </Message>
        )}
        <div>
          <Button
            type="submit"
            variant="solid"
            disabled={
              save.isPending || rows.length === 0 || problems.length > 0 || tooMany
            }
          >
            {rows.length > 0 ? `${rows.length} öğrenciyi ekle` : "Öğrencileri ekle"}
          </Button>
        </div>
      </form>
      {rows.length > 0 && !tooMany && (
        <Table
          label="Önizleme"
          columns={[
            { label: "Satır", numeric: true },
            { label: "Ad" },
            { label: "Soyad" },
            { label: "Sınıf" },
            { label: "Numara" },
          ]}
        >
          {rows.map((row) => (
            <tr key={row.row}>
              <TableCell numeric>{row.row}</TableCell>
              <TableCell dir="auto">{row.firstName}</TableCell>
              <TableCell dir="auto">{row.lastName}</TableCell>
              <TableCell dir="auto">{row.className || selected?.name}</TableCell>
              <TableCell>
                {row.studentNumber || <Muted>Otomatik</Muted>}
              </TableCell>
            </tr>
          ))}
        </Table>
      )}
    </div>
  );
}
