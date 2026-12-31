import { useQuery, useQueryClient } from "@tanstack/react-query";
import { parseResponse } from "hono/client";
import { api, request } from "../lib/api.ts";
import { useOrganization, useOrgMutation } from "../lib/organization.ts";
import { attemptKey, attemptsQuery } from "../lib/queries.ts";
import { ConfirmButton } from "./confirm-button.tsx";
import { ErrorMessage } from "./error-message.tsx";

/** Deletes all of an exam's attempts that are over. Hidden when there are none. */
export function DeleteResultsButton({
  exam,
}: {
  exam: { id: string; title: string };
}) {
  const queryClient = useQueryClient();
  const { id: organizationId } = useOrganization();
  const { data: attempts = [], error } = useQuery(
    attemptsQuery(organizationId, { examId: exam.id }),
  );
  const remove = useOrgMutation(async (counted: string[]) => {
    const { ids } = await request(
      parseResponse(
        api.exams[":id"]["delete-attempts"].$post({
          param: { id: exam.id },
          json: { ids: counted },
        }),
      ),
    );
    // A refresh that fails would leave the deleted results readable.
    for (const id of ids) {
      queryClient.removeQueries({ queryKey: attemptKey(organizationId, id) });
    }
  });
  const over = attempts.filter(({ status }) => status !== "in_progress");
  const unfinished = attempts.length - over.length;

  return (
    <>
      {over.length > 0 && (
        <ConfirmButton
          title="Bütün sonuçlar silinsin mi?"
          description={`“${exam.title}” sınavının ${over.length} sonucu, iptal edilenler de içinde, puanları ve notlarıyla birlikte kalıcı olarak silinir.${unfinished > 0 ? ` Devam eden ${unfinished} sınav silinmez.` : ""} Bu işlem geri alınamaz.`}
          confirmLabel="Evet, hepsini sil"
          disabled={remove.isPending}
          onConfirm={() => remove.mutate(over.map(({ id }) => id))}
        >
          Sonuçları sil
        </ConfirmButton>
      )}
      <ErrorMessage error={remove.error ?? error} />
    </>
  );
}
