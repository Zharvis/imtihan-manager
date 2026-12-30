import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { ErrorMessage } from "../../../components/error-message.tsx";
import { PageHeader } from "../../../components/page.tsx";
import { QuestionSetEditor } from "../../../components/question-set-editor.tsx";
import { useOrganization } from "../../../lib/organization.ts";
import { questionSetQuery } from "../../../lib/queries.ts";

export const Route = createFileRoute("/_authed/_admin/questions/sets/$setId")({
  component: EditQuestionSet,
});

function EditQuestionSet() {
  const { setId } = Route.useParams();
  const organization = useOrganization();
  const set = useQuery(questionSetQuery(organization.id, setId));

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Soru setini düzenle" />
      {set.data ? (
        <QuestionSetEditor key={setId} set={set.data} />
      ) : set.error ? (
        <ErrorMessage error={set.error} />
      ) : (
        <p>Yükleniyor…</p>
      )}
    </div>
  );
}
