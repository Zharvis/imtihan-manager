import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { parseResponse } from "hono/client";
import { ConfirmButton } from "../../../components/confirm-button.tsx";
import { ErrorMessage } from "../../../components/error-message.tsx";
import {
  NumberField,
  TextField,
} from "../../../components/fields.tsx";
import { FormDialog } from "../../../components/form-dialog.tsx";
import { ListStatus, Muted, PageHeader } from "../../../components/page.tsx";
import { List, ListRow } from "../../../components/ui/list.tsx";
import { api, request } from "../../../lib/api.ts";
import { formatPoints } from "../../../lib/format.ts";
import { useOrganization, useOrgMutation } from "../../../lib/organization.ts";
import { categoriesQuery } from "../../../lib/queries.ts";
import { notBlank } from "../../../lib/validation.ts";
import { AppLink } from "../../../components/ui/app-link.tsx";

export const Route = createFileRoute("/_authed/_admin/categories")({
  component: Categories,
});

const readCategory = (data: FormData) => ({
  name: String(data.get("name")),
  maxPoints: Number(data.get("maxPoints")),
});

function Categories() {
  const organization = useOrganization();
  const categories = useQuery(categoriesQuery(organization.id));
  const remove = useOrgMutation((id: string) =>
    request(parseResponse(api.categories[":id"].$delete({ param: { id } }))),
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Kategoriler">
        <FormDialog
          solid
          trigger="Kategori ekle"
          title="Yeni kategori"
          onSubmit={(data) =>
            request(
              parseResponse(api.categories.$post({ json: readCategory(data) })),
            )
          }
        >
          <CategoryFields />
        </FormDialog>
      </PageHeader>
      <ErrorMessage error={remove.error} />
      <ListStatus query={categories} empty="Henüz kategori yok." />
      {categories.data && categories.data.length > 0 && (
        <List label="Kategoriler">
          {categories.data.map((category) => (
            <ListRow key={category.id}>
              <span className="grow wrap-anywhere">
                <AppLink to="/questions" search={{ category: category.id }}>
                  {category.name}
                  <span className="sr-only"> (sorularını aç)</span>
                </AppLink>{" "}
                <Muted>
                  soru başına {formatPoints(category.maxPoints)} puan ·{" "}
                  {category.activeQuestionCount} etkin soru
                </Muted>
              </span>
              <FormDialog
                trigger={
                  <>
                    Düzenle<span className="sr-only"> {category.name}</span>
                  </>
                }
                title="Kategoriyi düzenle"
                onSubmit={(data) =>
                  request(
                    parseResponse(
                      api.categories[":id"].$put({
                        param: { id: category.id },
                        json: readCategory(data),
                      }),
                    ),
                  )
                }
              >
                <CategoryFields category={category} />
              </FormDialog>
              <ConfirmButton
                title="Kategori silinsin mi?"
                description={`“${category.name}” kalıcı olarak silinir.`}
                confirmLabel="Evet, sil"
                disabled={remove.isPending}
                onConfirm={() => remove.mutate(category.id)}
              >
                Sil<span className="sr-only"> {category.name}</span>
              </ConfirmButton>
            </ListRow>
          ))}
        </List>
      )}
    </div>
  );
}

function CategoryFields({
  category,
}: {
  category?: { name: string; maxPoints: number };
}) {
  return (
    <>
      <TextField
        label="Kategori adı"
        name="name"
        defaultValue={category?.name}
        {...notBlank}
      />
      <NumberField
        label="Soru başına en yüksek puan"
        description={
          category && "Oluşturulmuş sınavlar eski puanla devam eder."
        }
        name="maxPoints"
        min={0.5}
        max={1000}
        step={0.5}
        defaultValue={category?.maxPoints ?? 1}
      />
    </>
  );
}
