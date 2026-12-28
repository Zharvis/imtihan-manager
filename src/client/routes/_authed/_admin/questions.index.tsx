import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { parseResponse } from "hono/client";
import { z } from "zod";
import { Choice } from "../../../components/choice.tsx";
import { ConfirmButton } from "../../../components/confirm-button.tsx";
import { ErrorMessage } from "../../../components/error-message.tsx";
import { SelectField } from "../../../components/fields.tsx";
import { ListStatus, Muted, PageHeader } from "../../../components/page.tsx";
import { Button, ButtonLink } from "../../../components/ui/button.tsx";
import { List, ListRow } from "../../../components/ui/list.tsx";
import { api, request } from "../../../lib/api.ts";
import { useOrganization, useOrgMutation } from "../../../lib/organization.ts";
import { categoriesQuery, questionsQuery } from "../../../lib/queries.ts";
import { Message } from "../../../components/ui/status.tsx";
import { AppLink } from "../../../components/ui/app-link.tsx";

export const Route = createFileRoute("/_authed/_admin/questions/")({
  validateSearch: z.object({
    category: z.uuid().optional().catch(undefined),
    archived: z.boolean().optional().catch(undefined),
  }),
  component: Questions,
});

function Questions() {
  const { category, archived = false } = Route.useSearch();
  const navigate = Route.useNavigate();
  const organization = useOrganization();
  const categories = useQuery(categoriesQuery(organization.id));
  const questions = useQuery(
    questionsQuery(organization.id, { categoryId: category, archived }),
  );
  const setArchived = useOrgMutation(
    ({ id, ...json }: { id: string; archived: boolean }) =>
      request(
        parseResponse(
          api.questions[":id"].archived.$put({ param: { id }, json }),
        ),
      ),
  );
  const remove = useOrgMutation((id: string) =>
    request(parseResponse(api.questions[":id"].$delete({ param: { id } }))),
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Sorular">
        <ButtonLink variant="solid" to="/questions/new" search={{ category }}>
          Soru ekle
        </ButtonLink>
      </PageHeader>
      <div className="flex flex-wrap items-end gap-4">
        <SelectField
          label="Kategori"
          items={[
            { value: "all", label: "Tümü" },
            ...(categories.data ?? []).map(({ id, name }) => ({
              value: id,
              label: name,
            })),
          ]}
          value={category ?? "all"}
          onValueChange={(value) =>
            navigate({
              search: (previous) => ({
                ...previous,
                category: !value || value === "all" ? undefined : value,
              }),
            })
          }
        />
        <Choice
          label="Durum"
          options={[
            { value: "active", label: "Etkin" },
            { value: "archived", label: "Arşiv" },
          ]}
          value={archived ? "archived" : "active"}
          onChange={(value) =>
            navigate({
              search: (previous) => ({
                ...previous,
                archived: value === "archived" || undefined,
              }),
            })
          }
        />
      </div>
      <ErrorMessage
        error={categories.error ?? setArchived.error ?? remove.error}
      />
      {remove.data?.archived && (
        <Message status="info" role="status">
          Soru daha önce çekildiği için silinmedi, arşivlendi.
        </Message>
      )}
      <ListStatus
        query={questions}
        empty={archived ? "Arşivde soru yok." : "Henüz soru yok."}
      />
      {questions.data && questions.data.length > 0 && (
        <List label="Sorular">
          {questions.data.map(({ id, text, categoryName }) => (
            <ListRow key={id}>
              <span className="min-w-0 grow basis-60 wrap-anywhere">
                <AppLink to="/questions/$questionId" params={{ questionId: id }}>
                  {text}
                  <span className="sr-only"> (aç)</span>
                </AppLink>{" "}
                <Muted>{categoryName}</Muted>
              </span>
              <Button
                disabled={setArchived.isPending}
                onClick={() => setArchived.mutate({ id, archived: !archived })}
              >
                {archived ? "Arşivden çıkar" : "Arşivle"}
                <span className="sr-only"> {text}</span>
              </Button>
              {!archived && (
                <ConfirmButton
                  title="Soru silinsin mi?"
                  description="Daha önce çekilmiş bir soru silinmez, arşivlenir."
                  confirmLabel="Evet, sil"
                  disabled={remove.isPending}
                  onConfirm={() => remove.mutate(id)}
                >
                  Sil<span className="sr-only"> {text}</span>
                </ConfirmButton>
              )}
            </ListRow>
          ))}
        </List>
      )}
    </div>
  );
}
