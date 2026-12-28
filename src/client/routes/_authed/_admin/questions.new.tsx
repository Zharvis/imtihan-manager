import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { PageHeader } from "../../../components/page.tsx";
import { QuestionEditor } from "../../../components/question-editor.tsx";

export const Route = createFileRoute("/_authed/_admin/questions/new")({
  validateSearch: z.object({
    category: z.uuid().optional().catch(undefined),
  }),
  component: NewQuestion,
});

function NewQuestion() {
  const { category } = Route.useSearch();
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Yeni soru" />
      <QuestionEditor
        question={{
          categoryId: category ?? null,
          text: "",
          modelAnswer: null,
          criteria: [],
        }}
      />
    </div>
  );
}
