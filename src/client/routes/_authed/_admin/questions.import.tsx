import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { parseResponse } from "hono/client";
import { useMemo, useState } from "react";
import { z } from "zod";
import { missingPaths, placeIdsByPath } from "../../../../shared/place-paths.ts";
import {
  MAX_BULK_QUESTIONS,
  type BulkQuestionsInput,
} from "../../../../shared/schemas/question.ts";
import { ErrorMessage } from "../../../components/error-message.tsx";
import {
  SelectField,
  TextareaField,
  TextField,
} from "../../../components/fields.tsx";
import { Muted, PageHeader } from "../../../components/page.tsx";
import { AppLink } from "../../../components/ui/app-link.tsx";
import { Button } from "../../../components/ui/button.tsx";
import { Checkbox } from "../../../components/ui/checkbox.tsx";
import { FieldLegend, FieldSet } from "../../../components/ui/field.tsx";
import { Message } from "../../../components/ui/status.tsx";
import { Table, TableCell } from "../../../components/ui/table.tsx";
import { api, request } from "../../../lib/api.ts";
import { joinNames } from "../../../lib/format.ts";
import { useOrganization, useOrgMutation } from "../../../lib/organization.ts";
import { pathNames, pathText } from "../../../lib/places.ts";
import { placesQuery } from "../../../lib/queries.ts";
import {
  countColumns,
  guessSources,
  looksLikeHeader,
  pathOfRow,
  QUESTION_PARTS,
  readQuestions,
  readTable,
  withPlace,
  type QuestionPart,
  type Source,
  type Sources,
} from "../../../lib/question-rows.ts";

export const Route = createFileRoute("/_authed/_admin/questions/import")({
  validateSearch: z.object({
    place: z.uuid().optional().catch(undefined),
  }),
  component: ImportQuestions,
});

const PART_LABELS: Record<QuestionPart, string> = {
  text: "Soru metni",
  modelAnswer: "Örnek cevap",
  field: "Alan",
  course: "Ders",
  topic: "Konu",
};

/** For the parts that can be one typed value instead of a column. */
const VALUE_LABELS: Partial<Record<QuestionPart, string>> = {
  field: "Tüm soruların alanı",
  course: "Tüm soruların dersi",
  topic: "Tüm soruların konusu",
};

const SHOWN = 10;

const shorten = (text: string) =>
  text.length > 40 ? `${text.slice(0, 40).trimEnd()}…` : text;

const listPaths = (paths: string[][]) =>
  joinNames(paths.slice(0, SHOWN).map(pathText), ", ") +
  (paths.length > SHOWN ? ` ve ${paths.length - SHOWN} kayıt daha` : "");

function ImportQuestions() {
  const { place: placeId } = Route.useSearch();
  const organization = useOrganization();
  const places = useQuery(placesQuery(organization.id));
  const [text, setText] = useState("");
  const [headerChoice, setHeaderChoice] = useState<boolean | null>(null);
  const [choices, setChoices] = useState<Partial<Sources>>({});
  const save = useOrgMutation((json: BulkQuestionsInput) =>
    request(parseResponse(api.questions.bulk.$post({ json }))),
  );

  const table = useMemo(() => readTable(text), [text]);
  const columnCount = countColumns(table);
  const hasHeader = headerChoice ?? looksLikeHeader(table);
  const sources = useMemo(() => {
    // A choice from an earlier list can point past this one's columns.
    const usable = Object.entries(choices).filter(
      ([, source]) =>
        !source || !("column" in source) || source.column < columnCount,
    );
    return {
      ...withPlace(
        guessSources(table, hasHeader),
        placeId ? pathNames(places.data ?? [], placeId) : [],
      ),
      ...Object.fromEntries(usable),
    } as Sources;
  }, [table, columnCount, hasHeader, choices, placeId, places.data]);
  const rows = useMemo(
    () => readQuestions(table, sources, hasHeader),
    [table, sources, hasHeader],
  );
  const newPlaces = useMemo(
    () =>
      places.data
        ? missingPaths(
            rows.filter(({ problem }) => !problem).map(pathOfRow),
            placeIdsByPath(places.data),
          )
        : [],
    [rows, places.data],
  );

  const problems = rows.filter(({ problem }) => problem);
  const tooMany = rows.length > MAX_BULK_QUESTIONS;
  const columns = Array.from({ length: columnCount }, (_, index) => {
    const sample = table.find(({ cells }) => cells[index])?.cells[index] ?? "";
    return {
      value: String(index),
      label: `${index + 1}. sütun${sample && `: ${shorten(sample)}`}`,
    };
  });
  const choose = (part: QuestionPart, source: Source) => {
    save.reset();
    setChoices({ ...choices, [part]: source });
  };

  return (
    <div className="flex flex-col gap-6">
      <AppLink to="/questions" search={{ place: placeId }}>
        Sorular
      </AppLink>
      <PageHeader title="Toplu soru ekle" />
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          save.mutate(
            {
              questions: rows.map(
                ({ row: _row, problem: _problem, ...question }) => question,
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
        <TextareaField
          label="Soru listesi"
          description="Excel ya da Google E-Tablolar’dan satırları kopyalayıp yapıştırın. Başlık satırı yoksa sütunlar alan, ders, konu, soru, örnek cevap sırasıyla okunur; daha az sütun varsa son sütun sorudur. Listede olmayan bir alanı, dersi ya da konuyu aşağıda elle yazabilirsiniz."
          rows={8}
          value={text}
          readOnly={save.isPending}
          onValueChange={(value: string) => {
            setText(value);
            if (!value.trim()) setHeaderChoice(null);
            if (!save.isPending) save.reset();
          }}
        />
        {table.length > 0 && (
          <FieldSet card>
            <FieldLegend>Sütunlar</FieldLegend>
            <label className="flex items-center gap-2">
              <Checkbox
                checked={hasHeader}
                disabled={save.isPending}
                onCheckedChange={(checked) => {
                  save.reset();
                  setHeaderChoice(checked === true);
                }}
              />
              İlk satır başlık
            </label>
            {QUESTION_PARTS.map((part) => (
              <SourceFields
                key={part}
                part={part}
                source={sources[part]}
                columns={columns}
                disabled={save.isPending}
                onChange={(source) => choose(part, source)}
              />
            ))}
          </FieldSet>
        )}
        {tooMany && (
          <Message status="danger" role="alert">
            Bir seferde en çok {MAX_BULK_QUESTIONS} soru eklenebilir. Listede{" "}
            {rows.length} soru var; listeyi bölün.
          </Message>
        )}
        {problems.length > 0 && (
          <Message status="warning" role="status">
            Eklemeden önce şu satırları ya da sütun seçimini düzeltin:{" "}
            {problems
              .slice(0, SHOWN)
              .map(({ row, problem }) => `${row}. satır (${problem})`)
              .join(", ")}
            {problems.length > SHOWN &&
              ` ve ${problems.length - SHOWN} satır daha`}
            .
          </Message>
        )}
        {newPlaces.length > 0 && (
          <Message status="info" role="status">
            Şunlar yeni oluşturulacak: {listPaths(newPlaces)}.
          </Message>
        )}
        <ErrorMessage error={places.error ?? save.error} />
        {save.data && (
          <Message status="success" role="status">
            {save.data.added} soru eklendi.
            {save.data.createdPlaces.length > 0 &&
              ` Oluşturulanlar: ${listPaths(save.data.createdPlaces)}.`}
            {save.data.skipped > 0 &&
              ` Aynı yerde zaten kayıtlı olan ${save.data.skipped} soru atlandı.`}
          </Message>
        )}
        <div>
          <Button
            type="submit"
            variant="solid"
            disabled={
              save.isPending ||
              !places.data ||
              rows.length === 0 ||
              problems.length > 0 ||
              tooMany
            }
          >
            {rows.length > 0 ? `${rows.length} soruyu ekle` : "Soruları ekle"}
          </Button>
        </div>
      </form>
      {rows.length > 0 && !tooMany && (
        <Table
          label="Önizleme"
          columns={[
            { label: "Satır", numeric: true },
            ...QUESTION_PARTS.map((part) => ({ label: PART_LABELS[part] })),
          ]}
        >
          {rows.map((row) => (
            <tr key={row.row}>
              <TableCell numeric>{row.row}</TableCell>
              {QUESTION_PARTS.map((part) => (
                <TableCell
                  key={part}
                  dir="auto"
                  className="whitespace-pre-line"
                >
                  {row[part] || <Muted>–</Muted>}
                </TableCell>
              ))}
            </tr>
          ))}
        </Table>
      )}
    </div>
  );
}

const NONE = "none";
const TYPED = "typed";

function SourceFields({
  part,
  source,
  columns,
  disabled,
  onChange,
}: {
  part: QuestionPart;
  source: Source;
  columns: { value: string; label: string }[];
  disabled: boolean;
  onChange: (source: Source) => void;
}) {
  const valueLabel = VALUE_LABELS[part];
  const typed = source && "value" in source ? source.value : null;
  const selected = !source
    ? NONE
    : "column" in source
      ? String(source.column)
      : TYPED;
  return (
    <>
      <SelectField
        label={PART_LABELS[part]}
        items={[
          ...(part === "text" ? [] : [{ value: NONE, label: "Boş bırak" }]),
          ...(valueLabel ? [{ value: TYPED, label: "Elle yaz" }] : []),
          ...columns,
        ]}
        value={part === "text" && !source ? null : selected}
        disabled={disabled}
        onValueChange={(value) => {
          if (!value || value === selected) return;
          onChange(
            value === NONE
              ? null
              : value === TYPED
                ? { value: "" }
                : { column: Number(value) },
          );
        }}
      />
      {valueLabel && typed !== null && (
        <TextField
          label={valueLabel}
          autoComplete="off"
          maxLength={200}
          value={typed}
          disabled={disabled}
          onValueChange={(value: string) => onChange({ value })}
        />
      )}
    </>
  );
}
