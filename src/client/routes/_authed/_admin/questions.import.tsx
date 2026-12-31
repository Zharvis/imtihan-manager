import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { parseResponse } from "hono/client";
import { useMemo } from "react";
import { z } from "zod";
import {
  MAX_BULK_QUESTIONS,
  type BulkQuestionsInput,
} from "../../../../shared/schemas/question.ts";
import { ErrorMessage } from "../../../components/error-message.tsx";
import { TextareaField } from "../../../components/fields.tsx";
import { Muted, PageHeader } from "../../../components/page.tsx";
import { ColumnsCard, SourceFields } from "../../../components/source-fields.tsx";
import { AppLink } from "../../../components/ui/app-link.tsx";
import { Button } from "../../../components/ui/button.tsx";
import { Card } from "../../../components/ui/card.tsx";
import { Message } from "../../../components/ui/status.tsx";
import { Table, TableCell } from "../../../components/ui/table.tsx";
import { api, request } from "../../../lib/api.ts";
import { useOrganization, useOrgMutation } from "../../../lib/organization.ts";
import { listProblems } from "../../../lib/pasted-list.ts";
import { listPaths } from "../../../lib/places.ts";
import { placesQuery } from "../../../lib/queries.ts";
import {
  findNewPlaces,
  QUESTION_PARTS,
  questionList,
  type QuestionPart,
} from "../../../lib/question-rows.ts";
import { PART_LABELS, SAVED_LABELS } from "../../../lib/source-columns.ts";
import { usePastedList } from "../../../lib/use-pasted-list.ts";

export const Route = createFileRoute("/_authed/_admin/questions/import")({
  validateSearch: z.object({
    place: z.uuid().optional().catch(undefined),
  }),
  component: ImportQuestions,
});

/** For the parts that can be one typed value instead of a column. */
const VALUE_LABELS: Partial<Record<QuestionPart, string>> = {
  field: "Tüm soruların alanı",
  course: "Tüm soruların dersi",
  topic: "Tüm soruların konusu",
};

function ImportQuestions() {
  const { place: placeId } = Route.useSearch();
  const organization = useOrganization();
  const places = useQuery(placesQuery(organization.id));
  const save = useOrgMutation((json: BulkQuestionsInput) =>
    request(parseResponse(api.questions.bulk.$post({ json }))),
  );

  const kind = useMemo(
    () => questionList(places.data, placeId),
    [places.data, placeId],
  );
  const { list, clear, canSave, textProps, headerProps, sourceProps } =
    usePastedList(kind, save);
  const { rows, saved } = list;
  const newPlaces = useMemo(
    () => (places.data ? findNewPlaces(rows, places.data) : []),
    [rows, places.data],
  );

  return (
    <div data-wide className="flex flex-col gap-6">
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
            { onSuccess: clear },
          );
        }}
      >
        <Card className="flex flex-col gap-4">
          <TextareaField
            label="Soru listesi"
            description="Excel ya da Google E-Tablolar’dan satırları kopyalayıp yapıştırın. Başlık satırı yoksa sütunlar alan, ders, konu, soru, örnek cevap sırasıyla okunur; daha az sütun varsa son sütun sorudur. Listede olmayan bir alanı, dersi ya da konuyu aşağıda elle yazabilirsiniz."
            rows={8}
            {...textProps}
          />
        </Card>
        {list.columns.length > 0 && (
          <ColumnsCard {...headerProps}>
            {QUESTION_PARTS.map((part) => (
              <SourceFields
                key={part}
                label={PART_LABELS[part]}
                required={part === "text"}
                valueLabel={VALUE_LABELS[part]}
                saved={
                  part === "text" || part === "modelAnswer"
                    ? undefined
                    : { label: SAVED_LABELS[part], names: saved[part] ?? [] }
                }
                {...sourceProps(part)}
              />
            ))}
          </ColumnsCard>
        )}
        {list.tooMany && (
          <Message status="danger" role="alert">
            Bir seferde en çok {MAX_BULK_QUESTIONS} soru eklenebilir. Listede{" "}
            {rows.length} soru var; listeyi bölün.
          </Message>
        )}
        {list.problems.length > 0 && (
          <Message status="warning" role="status">
            Eklemeden önce şu satırları ya da sütun seçimini düzeltin:{" "}
            {listProblems(list.problems)}.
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
            disabled={!canSave}
          >
            {rows.length > 0 ? `${rows.length} soruyu ekle` : "Soruları ekle"}
          </Button>
        </div>
      </form>
      {list.isReadable && (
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
