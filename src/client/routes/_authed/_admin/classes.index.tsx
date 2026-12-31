import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { parseResponse } from "hono/client";
import { ConfirmButton } from "../../../components/confirm-button.tsx";
import { ErrorMessage } from "../../../components/error-message.tsx";
import { TextField } from "../../../components/fields.tsx";
import { FormDialog } from "../../../components/form-dialog.tsx";
import { ListStatus, Muted, PageHeader } from "../../../components/page.tsx";
import { List, ListRow, RowActions } from "../../../components/ui/list.tsx";
import { api, request } from "../../../lib/api.ts";
import { useOrganization, useOrgMutation } from "../../../lib/organization.ts";
import { classesQuery } from "../../../lib/queries.ts";
import { notBlank } from "../../../lib/validation.ts";
import { AppLink } from "../../../components/ui/app-link.tsx";
import { ButtonLink } from "../../../components/ui/button.tsx";

export const Route = createFileRoute("/_authed/_admin/classes/")({
  component: Classes,
});

const readClass = (data: FormData) => ({ name: String(data.get("name")) });

function Classes() {
  const organization = useOrganization();
  const classes = useQuery(classesQuery(organization.id));
  const remove = useOrgMutation((id: string) =>
    request(parseResponse(api.classes[":id"].$delete({ param: { id } }))),
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Sınıflar">
        <ButtonLink to="/classes/import">Öğrenci listesi yapıştır</ButtonLink>
        <FormDialog
          variant="solid"
          trigger="Sınıf ekle"
          title="Yeni sınıf"
          onSubmit={(data) =>
            request(
              parseResponse(api.classes.$post({ json: readClass(data) })),
            )
          }
        >
          <TextField label="Sınıf adı" name="name" {...notBlank} />
        </FormDialog>
      </PageHeader>
      <ErrorMessage error={remove.error} />
      <ListStatus query={classes} empty="Henüz sınıf yok." />
      {classes.data && classes.data.length > 0 && (
        <List surface label="Sınıflar">
          {classes.data.map(({ id, name, studentCount }) => (
            <ListRow key={id}>
              <span className="grow wrap-anywhere">
                <AppLink variant="row" to="/classes/$classId" params={{ classId: id }}>
                  <bdi>{name}</bdi>
                  <span className="sr-only"> (aç)</span>
                </AppLink>{" "}
                <Muted>{studentCount} öğrenci</Muted>
              </span>
              <RowActions>
                <FormDialog
                  variant="quiet"
                  trigger={
                    <>
                      Düzenle<span className="sr-only"> {name}</span>
                    </>
                  }
                  title="Sınıfı düzenle"
                  onSubmit={(data) =>
                    request(
                      parseResponse(
                        api.classes[":id"].$put({
                          param: { id },
                          json: readClass(data),
                        }),
                      ),
                    )
                  }
                >
                  <TextField
                    label="Sınıf adı"
                    name="name"
                    defaultValue={name}
                    {...notBlank}
                  />
                </FormDialog>
                <ConfirmButton
                  variant="quiet"
                  title="Sınıf silinsin mi?"
                  description={`“${name}” kalıcı olarak silinir.`}
                  confirmLabel="Evet, sil"
                  disabled={remove.isPending}
                  onConfirm={() => remove.mutate(id)}
                >
                  Sil<span className="sr-only"> {name}</span>
                </ConfirmButton>
              </RowActions>
            </ListRow>
          ))}
        </List>
      )}
    </div>
  );
}
