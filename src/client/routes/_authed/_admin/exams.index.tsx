import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { parseResponse } from "hono/client";
import { ConfirmButton } from "../../../components/confirm-button.tsx";
import { ErrorMessage } from "../../../components/error-message.tsx";
import { TextField } from "../../../components/fields.tsx";
import { FormDialog } from "../../../components/form-dialog.tsx";
import {
  List,
  ListRow,
  ListStatus,
  Muted,
  PageHeader,
} from "../../../components/page.tsx";
import { api, request } from "../../../lib/api.ts";
import { useOrganization, useOrgMutation } from "../../../lib/organization.ts";
import { examsQuery } from "../../../lib/queries.ts";
import { notBlank } from "../../../lib/validation.ts";
import { AppLink } from "../../../components/app-link.tsx";

export const Route = createFileRoute("/_authed/_admin/exams/")({
  component: Exams,
});

function Exams() {
  const organization = useOrganization();
  const navigate = Route.useNavigate();
  const exams = useQuery(examsQuery(organization.id));
  const remove = useOrgMutation((id: string) =>
    request(parseResponse(api.exams[":id"].$delete({ param: { id } }))),
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Sınavlar">
        <FormDialog
          solid
          trigger="Sınav hazırla"
          title="Yeni sınav taslağı"
          onSubmit={async (data) => {
            const { id } = await request(
              parseResponse(
                api.exams.$post({ json: { title: String(data.get("title")) } }),
              ),
            );
            await navigate({ to: "/exams/$examId", params: { examId: id } });
          }}
        >
          <TextField label="Sınav adı" name="title" {...notBlank} />
        </FormDialog>
      </PageHeader>
      <ErrorMessage error={remove.error} />
      <ListStatus query={exams} empty="Henüz sınav yok." />
      {exams.data && exams.data.length > 0 && (
        <List label="Sınavlar">
          {exams.data.map(({ id, title, status }) => (
            <ListRow key={id}>
              <span className="grow wrap-anywhere">
                <AppLink to="/exams/$examId" params={{ examId: id }}>
                  {title}
                  <span className="sr-only"> (aç)</span>
                </AppLink>{" "}
                <Muted>{status === "draft" ? "Taslak" : "Oluşturuldu"}</Muted>
              </span>
              <ConfirmButton
                title="Sınav silinsin mi?"
                description={`“${title}” kalıcı olarak silinir. Yapılmış bir sınav silinemez.`}
                confirmLabel="Evet, sil"
                disabled={remove.isPending}
                onConfirm={() => remove.mutate(id)}
              >
                Sil<span className="sr-only"> {title}</span>
              </ConfirmButton>
            </ListRow>
          ))}
        </List>
      )}
    </div>
  );
}
