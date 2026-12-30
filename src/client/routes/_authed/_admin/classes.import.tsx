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
import { AppLink } from "../../../components/ui/app-link.tsx";
import { Button } from "../../../components/ui/button.tsx";
import { Message } from "../../../components/ui/status.tsx";
import { Table, TableCell } from "../../../components/ui/table.tsx";
import { api, request } from "../../../lib/api.ts";
import { joinNames } from "../../../lib/format.ts";
import { useOrganization, useOrgMutation } from "../../../lib/organization.ts";
import { classesQuery } from "../../../lib/queries.ts";
import { parseStudentRows } from "../../../lib/student-rows.ts";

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
  const rows = useMemo(
    () => parseStudentRows(text, classId === undefined),
    [text, classId],
  );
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
              students: rows.map(({ line: _line, problem: _problem, ...row }) => row),
            },
            { onSuccess: () => setText("") },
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
          description="Excel ya da Google E-Tablolar’dan satırları kopyalayıp yapıştırın. Sütun sırası: ad, soyad, sınıf, numara (isteğe bağlı). Numarası olmayan öğrencilere 4 karakterlik bir numara verilir. Sıra farklıysa başlık satırını da kopyalayın. Elle yazarken sütunları virgülle ayırın."
          rows={8}
          value={text}
          readOnly={save.isPending}
          onValueChange={(value) => {
            setText(value);
            if (!save.isPending) save.reset();
          }}
        />
        {tooMany && (
          <Message status="danger" role="alert">
            Bir seferde en çok {MAX_BULK_STUDENTS} öğrenci eklenebilir. Listede{" "}
            {rows.length} öğrenci var; listeyi bölün.
          </Message>
        )}
        {problems.length > 0 && (
          <Message status="warning" role="status">
            Eklemeden önce şu satırları düzeltin:{" "}
            {problems
              .slice(0, 10)
              .map(({ line, problem }) => `${line}. satır (${problem})`)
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
            <tr key={row.line}>
              <TableCell numeric>{row.line}</TableCell>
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
