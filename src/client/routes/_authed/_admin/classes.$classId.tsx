import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { parseResponse } from "hono/client";
import { z } from "zod";
import { ArchiveFilter } from "../../../components/archive-filter.tsx";
import { ConfirmButton } from "../../../components/confirm-button.tsx";
import { ErrorMessage } from "../../../components/error-message.tsx";
import {
  SelectField,
  TextField,
} from "../../../components/fields.tsx";
import { FormDialog } from "../../../components/form-dialog.tsx";
import { ListStatus, Muted, PageHeader } from "../../../components/page.tsx";
import { List, ListRow, RowActions } from "../../../components/ui/list.tsx";
import { api, request } from "../../../lib/api.ts";
import { useOrganization, useOrgMutation } from "../../../lib/organization.ts";
import {
  classesQuery,
  classQuery,
  studentsQuery,
} from "../../../lib/queries.ts";
import { notBlank } from "../../../lib/validation.ts";
import { AppLink } from "../../../components/ui/app-link.tsx";
import { Button, ButtonLink } from "../../../components/ui/button.tsx";

export const Route = createFileRoute("/_authed/_admin/classes/$classId")({
  validateSearch: z.object({
    archived: z.boolean().optional().catch(undefined),
  }),
  component: ClassPage,
});

const readStudent = (data: FormData) => ({
  firstName: String(data.get("firstName")),
  lastName: String(data.get("lastName")),
  studentNumber: String(data.get("studentNumber")),
  classId: String(data.get("classId")),
});

function ClassPage() {
  const { classId } = Route.useParams();
  const { archived = false } = Route.useSearch();
  const navigate = Route.useNavigate();
  const organization = useOrganization();
  const current = useQuery(classQuery(organization.id, classId));
  const students = useQuery(
    studentsQuery(organization.id, { classId, archived }),
  );
  const setArchived = useOrgMutation(
    ({ id, ...json }: { id: string; archived: boolean }) =>
      request(
        parseResponse(
          api.students[":id"].archived.$put({ param: { id }, json }),
        ),
      ),
  );
  const remove = useOrgMutation((id: string) =>
    request(parseResponse(api.students[":id"].$delete({ param: { id } }))),
  );

  if (!current.data) {
    return current.error ? (
      <ErrorMessage error={current.error} />
    ) : (
      <p>Yükleniyor…</p>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <AppLink to="/classes">Tüm sınıflar</AppLink>
      <PageHeader title={current.data.name}>
        <ButtonLink to="/classes/import" search={{ class: classId }}>
          Öğrenci listesi yapıştır
        </ButtonLink>
        <FormDialog
          variant="solid"
          trigger="Öğrenci ekle"
          title="Yeni öğrenci"
          onSubmit={(data) =>
            request(
              parseResponse(api.students.$post({ json: readStudent(data) })),
            )
          }
        >
          <StudentFields classId={classId} />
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
        query={students}
        empty={
          archived ? "Bu sınıfın arşivinde öğrenci yok." : "Bu sınıfta öğrenci yok."
        }
      />
      {students.data && students.data.length > 0 && (
        <List surface label="Öğrenciler">
          {students.data.map((student) => {
            const name = `${student.firstName} ${student.lastName}`;
            return (
              <ListRow key={student.id}>
                <span className="grow wrap-anywhere">
                  <AppLink
                    variant="row"
                    to="/students/$studentId"
                    params={{ studentId: student.id }}
                  >
                    <bdi>{name}</bdi>
                    <span className="sr-only"> (aç)</span>
                  </AppLink>{" "}
                  <Muted>{student.studentNumber}</Muted>
                </span>
                <RowActions>
                  <FormDialog
                    variant="quiet"
                    trigger={
                      <>
                        Düzenle<span className="sr-only"> {name}</span>
                      </>
                    }
                    title="Öğrenciyi düzenle"
                    onSubmit={(data) =>
                      request(
                        parseResponse(
                          api.students[":id"].$put({
                            param: { id: student.id },
                            json: readStudent(data),
                          }),
                        ),
                      )
                    }
                  >
                    <StudentFields classId={classId} student={student} />
                  </FormDialog>
                  <Button
                    variant="quiet"
                    disabled={setArchived.isPending}
                    onClick={() =>
                      setArchived.mutate({ id: student.id, archived: !archived })
                    }
                  >
                    {archived ? "Arşivden çıkar" : "Arşivle"}
                    <span className="sr-only"> {name}</span>
                  </Button>
                  <ConfirmButton
                    variant="quiet"
                    title="Öğrenci silinsin mi?"
                    description={`${name} kalıcı olarak silinir. Sınava girmiş bir öğrenci buradan silinemez, arşivlenebilir.`}
                    confirmLabel="Evet, sil"
                    disabled={remove.isPending}
                    onConfirm={() => remove.mutate(student.id)}
                  >
                    Sil<span className="sr-only"> {name}</span>
                  </ConfirmButton>
                </RowActions>
              </ListRow>
            );
          })}
        </List>
      )}
    </div>
  );
}

function StudentFields({
  classId,
  student,
}: {
  classId: string;
  student?: {
    firstName: string;
    lastName: string;
    studentNumber: string | null;
  };
}) {
  const organization = useOrganization();
  const classes = useQuery(classesQuery(organization.id));
  return (
    <>
      <TextField
        label="Ad"
        name="firstName"
        defaultValue={student?.firstName}
        autoComplete="off"
        {...notBlank}
      />
      <TextField
        label="Soyad"
        name="lastName"
        defaultValue={student?.lastName}
        autoComplete="off"
        {...notBlank}
      />
      <TextField
        label="Öğrenci numarası (isteğe bağlı)"
        name="studentNumber"
        description={
          student ? undefined : "Boş bırakırsanız 4 karakterlik bir numara verilir."
        }
        defaultValue={student?.studentNumber ?? ""}
        autoComplete="off"
        maxLength={50}
      />
      <SelectField
        label="Sınıf"
        name="classId"
        items={(classes.data ?? []).map(({ id, name }) => ({
          value: id,
          label: name,
        }))}
        defaultValue={classId}
        required
      />
    </>
  );
}
