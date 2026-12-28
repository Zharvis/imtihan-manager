import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { ErrorMessage } from "../../../components/error-message.tsx";
import { PageHeader } from "../../../components/page.tsx";
import { QuestionEditor } from "../../../components/question-editor.tsx";
import { useOrganization } from "../../../lib/organization.ts";
import { questionQuery } from "../../../lib/queries.ts";

export const Route = createFileRoute("/_authed/_admin/questions/$questionId")({
  component: EditQuestion,
});

function EditQuestion() {
  const { questionId } = Route.useParams();
  const organization = useOrganization();
  const question = useQuery(questionQuery(organization.id, questionId));

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Soruyu düzenle" />
      {question.data ? (
        <QuestionEditor key={questionId} question={question.data} />
      ) : question.error ? (
        <ErrorMessage error={question.error} />
      ) : (
        <p>Yükleniyor…</p>
      )}
    </div>
  );
}
