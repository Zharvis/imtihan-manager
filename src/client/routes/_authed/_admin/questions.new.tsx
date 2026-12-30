import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { PageHeader } from "../../../components/page.tsx";
import { QuestionEditor } from "../../../components/question-editor.tsx";
import { EMPTY_CONTENT } from "../../../lib/question-content.ts";

export const Route = createFileRoute("/_authed/_admin/questions/new")({
  validateSearch: z.object({
    place: z.uuid().optional().catch(undefined),
  }),
  component: NewQuestion,
});

function NewQuestion() {
  const { place } = Route.useSearch();
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Yeni soru" />
      <QuestionEditor
        question={{
          placeId: place ?? null,
          ...EMPTY_CONTENT,
        }}
      />
    </div>
  );
}
