import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { PageHeader } from "../../../components/page.tsx";
import { QuestionSetEditor } from "../../../components/question-set-editor.tsx";

export const Route = createFileRoute("/_authed/_admin/questions/sets/new")({
  validateSearch: z.object({
    place: z.uuid().optional().catch(undefined),
  }),
  component: NewQuestionSet,
});

function NewQuestionSet() {
  const { place } = Route.useSearch();
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Yeni soru seti" />
      <QuestionSetEditor
        set={{ placeId: place ?? null, title: null, questions: [] }}
      />
    </div>
  );
}
