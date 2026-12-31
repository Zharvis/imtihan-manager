import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { parseResponse } from "hono/client";
import { z } from "zod";
import { ArchiveFilter } from "../../../components/archive-filter.tsx";
import { ConfirmButton } from "../../../components/confirm-button.tsx";
import { CopyExamButton } from "../../../components/copy-exam-button.tsx";
import { ErrorMessage } from "../../../components/error-message.tsx";
import { TextField } from "../../../components/fields.tsx";
import { FormDialog } from "../../../components/form-dialog.tsx";
import { ListStatus, PageHeader } from "../../../components/page.tsx";
import { Button } from "../../../components/ui/button.tsx";
import { List, ListRow, RowActions } from "../../../components/ui/list.tsx";
import { api, request } from "../../../lib/api.ts";
import { useOrganization, useOrgMutation } from "../../../lib/organization.ts";
import { examsQuery } from "../../../lib/queries.ts";
import { notBlank } from "../../../lib/validation.ts";
import { Badge } from "../../../components/ui/status.tsx";
import { AppLink } from "../../../components/ui/app-link.tsx";

export const Route = createFileRoute("/_authed/_admin/exams/")({
  validateSearch: z.object({
    archived: z.boolean().optional().catch(undefined),
  }),
  component: Exams,
});

function Exams() {
  const { archived = false } = Route.useSearch();
  const organization = useOrganization();
  const navigate = Route.useNavigate();
  const exams = useQuery(examsQuery(organization.id, archived));
  const setArchived = useOrgMutation(
    ({ id, ...json }: { id: string; archived: boolean }) =>
      request(
        parseResponse(
          api.exams[":id"].archived.$put({ param: { id }, json }),
        ),
      ),
  );
  const remove = useOrgMutation((id: string) =>
    request(parseResponse(api.exams[":id"].$delete({ param: { id } }))),
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Sınavlar">
        <FormDialog
          variant="solid"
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
      <ArchiveFilter
        archived={archived}
        onChange={(next) =>
          navigate({ search: { archived: next || undefined } })
        }
      />
      <ErrorMessage error={setArchived.error ?? remove.error} />
      <ListStatus
        query={exams}
        empty={archived ? "Arşivde sınav yok." : "Henüz sınav yok."}
      />
      {exams.data && exams.data.length > 0 && (
        <List surface label="Sınavlar">
          {exams.data.map(({ id, title, status }) => (
            <ListRow key={id}>
              <span className="grow wrap-anywhere">
                <AppLink variant="row" to="/exams/$examId" params={{ examId: id }}>
                  <bdi>{title}</bdi>
                  <span className="sr-only"> (aç)</span>
                </AppLink>{" "}
                <Badge
                  className="ms-1"
                  status={status === "draft" ? "neutral" : "success"}
                >
                  {status === "draft" ? "Taslak" : "Oluşturuldu"}
                </Badge>
              </span>
              <RowActions>
                <CopyExamButton variant="quiet" exam={{ id, title }} />
                {(archived || status === "created") && (
                  <Button
                    variant="quiet"
                    disabled={setArchived.isPending}
                    onClick={() => setArchived.mutate({ id, archived: !archived })}
                  >
                    {archived ? "Arşivden çıkar" : "Arşivle"}
                    <span className="sr-only"> {title}</span>
                  </Button>
                )}
                <ConfirmButton
                  variant="quiet"
                  title="Sınav silinsin mi?"
                  description={`“${title}” kalıcı olarak silinir. Yapılmış bir sınavı silmek için önce sayfasını açıp sonuçlarını silin; devam edenler önce bitirilmeli ya da iptal edilmeli. Silmek yerine arşivleyebilirsiniz.`}
                  confirmLabel="Evet, sil"
                  disabled={remove.isPending}
                  onConfirm={() => remove.mutate(id)}
                >
                  Sil<span className="sr-only"> {title}</span>
                </ConfirmButton>
              </RowActions>
            </ListRow>
          ))}
        </List>
      )}
    </div>
  );
}
