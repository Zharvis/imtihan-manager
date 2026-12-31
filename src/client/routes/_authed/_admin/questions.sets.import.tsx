import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { parseResponse } from "hono/client";
import { useMemo, useState } from "react";
import { z } from "zod";
import { PLACE_LEVELS, type PlaceLevel } from "../../../../shared/schemas/place.ts";
import type { BulkQuestionSetsInput } from "../../../../shared/schemas/question-set.ts";
import { MAX_BULK_QUESTIONS } from "../../../../shared/schemas/question.ts";
import { ErrorMessage } from "../../../components/error-message.tsx";
import { SelectField, TextareaField } from "../../../components/fields.tsx";
import { Muted, PageHeader } from "../../../components/page.tsx";
import { ColumnsCard, SourceFields } from "../../../components/source-fields.tsx";
import { AppLink } from "../../../components/ui/app-link.tsx";
import { Button } from "../../../components/ui/button.tsx";
import { Card } from "../../../components/ui/card.tsx";
import { Message } from "../../../components/ui/status.tsx";
import { Switch } from "../../../components/ui/switch.tsx";
import { Table, TableCell } from "../../../components/ui/table.tsx";
import { api, request } from "../../../lib/api.ts";
import { useOrganization, useOrgMutation } from "../../../lib/organization.ts";
import { listProblems } from "../../../lib/pasted-list.ts";
import { listPaths } from "../../../lib/places.ts";
import { placesQuery } from "../../../lib/queries.ts";
import { findNewPlaces } from "../../../lib/question-rows.ts";
import { setList, type SetColumnRole } from "../../../lib/set-rows.ts";
import {
  PART_LABELS,
  SAVED_LABELS,
  SET_COLUMN_LABELS,
} from "../../../lib/source-columns.ts";
import { usePastedList } from "../../../lib/use-pasted-list.ts";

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

function ImportQuestionSets() {
  const { place: placeId } = Route.useSearch();
  const organization = useOrganization();
  const places = useQuery(placesQuery(organization.id));
  const [withAnswers, setWithAnswers] = useState(true);
  const [roles, setRoles] = useState<Record<number, SetColumnRole>>({});
  const save = useOrgMutation((json: BulkQuestionSetsInput) =>
    request(parseResponse(api["question-sets"].bulk.$post({ json }))),
  );

  const kind = useMemo(
    () => setList(places.data, placeId, { withAnswers, choices: roles }),
    [places.data, placeId, withAnswers, roles],
  );
  const { list, change, clear, canSave, textProps, headerProps, sourceProps } =
    usePastedList(kind, save);
  const { rows, length, saved } = list;
  const newPlaces = useMemo(
    () => (places.data ? findNewPlaces(rows, places.data) : []),
    [rows, places.data],
  );

  return (
    <div data-wide className="flex flex-col gap-6">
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
            { onSuccess: clear },
          );
        }}
      >
        <Card className="flex flex-col gap-4">
          <label className="flex items-center gap-2 self-start">
            <Switch
              checked={withAnswers}
              disabled={save.isPending}
              onCheckedChange={(checked) =>
                change(() => setWithAnswers(checked))
              }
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
            {...textProps}
          />
        </Card>
        {list.columns.length > 0 && (
          <ColumnsCard {...headerProps}>
            {PLACE_LEVELS.map((level) => (
              <SourceFields
                key={level}
                label={PART_LABELS[level]}
                valueLabel={VALUE_LABELS[level]}
                saved={{ label: SAVED_LABELS[level], names: saved[level] ?? [] }}
                {...sourceProps(level)}
              />
            ))}
            <Muted className="col-span-full">
              {withAnswers
                ? "Kalan sütunların ne olduğunu seçin. Sorular soldan sağa sıralanır; ilk cevap ilk sorunun, ikinci cevap ikinci sorunundur."
                : "Kalan sütunların ne olduğunu seçin. Sorular soldan sağa sıralanır."}
            </Muted>
            {list.setColumns.map(({ column, role }) => (
              <SelectField
                key={column}
                label={list.columns[column]!.label}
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
                  change(() =>
                    setRoles({ ...roles, [column]: value as SetColumnRole }),
                  );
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
        {list.tooMany && (
          <Message status="danger" role="alert">
            Bir seferde en çok {MAX_BULK_QUESTIONS} soru eklenebilir. Listede{" "}
            {list.count} soru var; listeyi bölün.
          </Message>
        )}
        {list.problems.length > 0 && (
          <Message status="warning" role="status">
            Bütün setlerde aynı sayıda soru olmalı. Eklemeden önce şu satırları
            ya da sütun seçimini düzeltin:{" "}
            {listProblems(list.problems)}.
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
        {list.isReadable && <p>Her satır {length} soruluk bir set.</p>}
        <div>
          <Button
            type="submit"
            variant="solid"
            disabled={!canSave}
          >
            {rows.length > 0 ? `${rows.length} seti ekle` : "Setleri ekle"}
          </Button>
        </div>
      </form>
      {list.isReadable && (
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
