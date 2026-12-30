import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { parseResponse } from "hono/client";
import { useMemo, useState } from "react";
import { z } from "zod";
import { missingPaths, placeIdsByPath } from "../../../../shared/place-paths.ts";
import { PLACE_LEVELS, type PlaceLevel } from "../../../../shared/schemas/place.ts";
import type { BulkQuestionSetsInput } from "../../../../shared/schemas/question-set.ts";
import { MAX_BULK_QUESTIONS } from "../../../../shared/schemas/question.ts";
import { ErrorMessage } from "../../../components/error-message.tsx";
import { SelectField, TextareaField } from "../../../components/fields.tsx";
import { Muted, PageHeader } from "../../../components/page.tsx";
import { ColumnsCard, SourceFields } from "../../../components/source-fields.tsx";
import { AppLink } from "../../../components/ui/app-link.tsx";
import { Button } from "../../../components/ui/button.tsx";
import { Message } from "../../../components/ui/status.tsx";
import { Switch } from "../../../components/ui/switch.tsx";
import { Table, TableCell } from "../../../components/ui/table.tsx";
import { api, request } from "../../../lib/api.ts";
import { joinNames } from "../../../lib/format.ts";
import { useOrganization, useOrgMutation } from "../../../lib/organization.ts";
import { pathNames, pathText } from "../../../lib/places.ts";
import { placesQuery } from "../../../lib/queries.ts";
import {
  countColumns,
  guessPlaceSources,
  looksLikeHeader,
  matchPlaces,
  pathOfRow,
  readTable,
  usableChoices,
  withPlace,
  type PlaceSources,
} from "../../../lib/question-rows.ts";
import { readSets, type SetColumnRole } from "../../../lib/set-rows.ts";
import {
  columnItems,
  PART_LABELS,
  SAVED_LABELS,
  SET_COLUMN_LABELS,
} from "../../../lib/source-columns.ts";

export const Route = createFileRoute("/_authed/_admin/questions/sets/import")({
  validateSearch: z.object({
    place: z.uuid().optional().catch(undefined),
  }),
  component: ImportQuestionSets,
});

const VALUE_LABELS: Record<PlaceLevel, string> = {
  field: "Tüm setlerin alanı",
  course: "Tüm setlerin dersi",
  topic: "Tüm setlerin konusu",
};

const SHOWN = 10;

const listPaths = (paths: string[][]) =>
  joinNames(paths.slice(0, SHOWN).map(pathText), ", ") +
  (paths.length > SHOWN ? ` ve ${paths.length - SHOWN} kayıt daha` : "");

function ImportQuestionSets() {
  const { place: placeId } = Route.useSearch();
  const organization = useOrganization();
  const places = useQuery(placesQuery(organization.id));
  const [text, setText] = useState("");
  const [withAnswers, setWithAnswers] = useState(true);
  const [headerChoice, setHeaderChoice] = useState<boolean | null>(null);
  const [choices, setChoices] = useState<Partial<PlaceSources>>({});
  const [roles, setRoles] = useState<Record<number, SetColumnRole>>({});
  const save = useOrgMutation((json: BulkQuestionSetsInput) =>
    request(parseResponse(api["question-sets"].bulk.$post({ json }))),
  );

  const table = useMemo(() => readTable(text), [text]);
  const columnCount = countColumns(table);
  const hasHeader = headerChoice ?? looksLikeHeader(table);
  const { sources, saved } = useMemo(() => {
    const chosen: PlaceSources = {
      ...withPlace(
        guessPlaceSources(table, hasHeader),
        placeId ? pathNames(places.data ?? [], placeId) : [],
      ),
      ...usableChoices(choices, columnCount),
    };
    return matchPlaces(chosen, table, hasHeader, places.data ?? []);
  }, [table, columnCount, hasHeader, choices, placeId, places.data]);
  const list = useMemo(
    () => readSets(table, { withAnswers, hasHeader, sources, choices: roles }),
    [table, withAnswers, hasHeader, sources, roles],
  );
  const columns = columnItems(table);
  const { rows, length } = list;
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
  const problems = list.problem ? [] : rows.filter(({ problem }) => problem);
  const tooMany = rows.length * length > MAX_BULK_QUESTIONS;
  const isReadable = rows.length > 0 && !list.problem && !tooMany;

  return (
    <div className="flex flex-col gap-6">
      <AppLink to="/questions" search={{ place: placeId }}>
        Sorular
      </AppLink>
      <PageHeader title="Toplu soru seti ekle" />
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          save.mutate(
            {
              sets: rows.map(
                ({ row: _row, problem: _problem, ...set }) => set,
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
        <label className="flex items-center gap-2 self-start">
          <Switch
            checked={withAnswers}
            disabled={save.isPending}
            onCheckedChange={(checked) => {
              save.reset();
              setWithAnswers(checked);
            }}
          />
          Cevaplar da var
        </label>
        <TextareaField
          label="Soru seti listesi"
          description={
            withAnswers
              ? "Excel ya da Google E-Tablolar’dan satırları kopyalayıp yapıştırın. Her satır bir settir. Başlık satırı yoksa sütunlar 1. soru, 1. cevap, 2. soru, 2. cevap sırasıyla okunur; sıra farklıysa aşağıda değiştirebilirsiniz."
              : "Excel ya da Google E-Tablolar’dan satırları kopyalayıp yapıştırın. Her satır bir settir ve her sütunda bir soru vardır. Soru olmayan sütunları aşağıda değiştirebilirsiniz."
          }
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
          <ColumnsCard
            hasHeader={hasHeader}
            disabled={save.isPending}
            onHeaderChange={(checked) => {
              save.reset();
              setHeaderChoice(checked);
            }}
          >
            {PLACE_LEVELS.map((level) => (
              <SourceFields
                key={level}
                label={PART_LABELS[level]}
                source={sources[level]}
                columns={columns}
                valueLabel={VALUE_LABELS[level]}
                saved={{ label: SAVED_LABELS[level], names: saved[level] }}
                disabled={save.isPending}
                onChange={(source) => {
                  save.reset();
                  setChoices({ ...choices, [level]: source });
                }}
              />
            ))}
            <Muted>
              {withAnswers
                ? "Kalan sütunların ne olduğunu seçin. Sorular soldan sağa sıralanır; ilk cevap ilk sorunun, ikinci cevap ikinci sorunundur."
                : "Kalan sütunların ne olduğunu seçin. Sorular soldan sağa sıralanır."}
            </Muted>
            {list.columns.map(({ column, role }) => (
              <SelectField
                key={column}
                label={columns[column]!.label}
                items={(["text", "modelAnswer", "skip"] as const)
                  .filter((value) => withAnswers || value !== "modelAnswer")
                  .map((value) => ({
                    value,
                    label: SET_COLUMN_LABELS[value],
                  }))}
                value={role}
                disabled={save.isPending}
                onValueChange={(value) => {
                  if (!value || value === role) return;
                  save.reset();
                  setRoles({ ...roles, [column]: value as SetColumnRole });
                }}
              />
            ))}
          </ColumnsCard>
        )}
        {list.problem && (
          <Message status="warning" role="status">
            {list.problem}
          </Message>
        )}
        {tooMany && (
          <Message status="danger" role="alert">
            Bir seferde en çok {MAX_BULK_QUESTIONS} soru eklenebilir. Listede{" "}
            {rows.length * length} soru var; listeyi bölün.
          </Message>
        )}
        {problems.length > 0 && (
          <Message status="warning" role="status">
            Bütün setlerde aynı sayıda soru olmalı. Eklemeden önce şu satırları
            ya da sütun seçimini düzeltin:{" "}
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
            Şunlar yeni oluşturulacak:{" "}
            {listPaths(newPlaces)}.
          </Message>
        )}
        <ErrorMessage error={places.error ?? save.error} />
        {save.data && (
          <Message status="success" role="status">
            {save.data.added} soru seti eklendi.
            {save.data.createdPlaces.length > 0 &&
              ` Oluşturulanlar: ${listPaths(save.data.createdPlaces)}.`}
            {save.data.skipped > 0 &&
              ` Aynı yerde aynı sorularla zaten kayıtlı olan ${save.data.skipped} set atlandı.`}
          </Message>
        )}
        {isReadable && <p>Her satır {length} soruluk bir set.</p>}
        <div>
          <Button
            type="submit"
            variant="solid"
            disabled={
              save.isPending ||
              !places.data ||
              !isReadable ||
              problems.length > 0
            }
          >
            {rows.length > 0 ? `${rows.length} seti ekle` : "Setleri ekle"}
          </Button>
        </div>
      </form>
      {isReadable && (
        <Table
          label="Önizleme"
          columns={[
            { label: "Satır", numeric: true },
            ...PLACE_LEVELS.map((level) => ({ label: PART_LABELS[level] })),
            ...Array.from({ length }, (_, index) => [
              { label: `${index + 1}. soru` },
              ...(withAnswers ? [{ label: `${index + 1}. cevap` }] : []),
            ]).flat(),
          ]}
        >
          {rows.map(({ row, questions, ...place }) => (
            <tr key={row}>
              <TableCell numeric>{row}</TableCell>
              {PLACE_LEVELS.map((level) => (
                <TableCell key={level} dir="auto">
                  {place[level] || <Muted>–</Muted>}
                </TableCell>
              ))}
              {questions
                .flatMap((question, index) => [
                  { key: `${index}-text`, value: question.text },
                  ...(withAnswers
                    ? [{ key: `${index}-answer`, value: question.modelAnswer }]
                    : []),
                ])
                .map(({ key, value }) => (
                  <TableCell
                    key={key}
                    dir="auto"
                    className="whitespace-pre-line"
                  >
                    {value || <Muted>–</Muted>}
                  </TableCell>
                ))}
            </tr>
          ))}
        </Table>
      )}
    </div>
  );
}
