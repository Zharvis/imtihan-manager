import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { parseResponse } from "hono/client";
import { useState } from "react";
import type { NumberRange } from "../../shared/number-question.ts";
import type { QuestionInput, QuestionType } from "../../shared/schemas/question.ts";
import { api, request } from "../lib/api.ts";
import { useOrganization } from "../lib/organization.ts";
import { UNCATEGORIZED } from "../lib/places.ts";
import { placesQuery } from "../lib/queries.ts";
import {
  contentInput,
  type CriterionDraft,
  type QuestionContent,
} from "../lib/question-content.ts";
import { useEditSession } from "../lib/use-edit-session.ts";
import { ErrorMessage } from "./error-message.tsx";
import { Lockable } from "./lockable.tsx";
import { PlaceSelect } from "./question-browser.tsx";
import {
  CriteriaFields,
  CriteriaHint,
  QuestionContentFields,
} from "./question-content.tsx";
import { Button } from "./ui/button.tsx";
import { Card, CardBand, CardTitle } from "./ui/card.tsx";

interface QuestionEditorProps {
  question: {
    /** Missing for a new question. */
    id?: string;
    placeId: string | null;
    type: QuestionType;
    text: string;
    modelAnswer: string | null;
    criteria: CriterionDraft[];
  } & NumberRange;
}

export function QuestionEditor({ question }: QuestionEditorProps) {
  const organization = useOrganization();
  const navigate = useNavigate();
  const { isSaving, error, saved, edited, save } = useEditSession();
  // Also once saved, while the next page loads.
  const isLocked = isSaving || saved !== null;
  const places = useQuery(placesQuery(organization.id));
  const [placeId, setPlaceId] = useState(question.placeId);
  const [content, setContent] = useState<QuestionContent>({
    ...question,
    modelAnswer: question.modelAnswer ?? "",
  });
  function changeContent(next: QuestionContent) {
    edited();
    setContent(next);
  }
  async function saveAndLeave() {
    const { id } = question;
    const json: QuestionInput = { placeId, ...contentInput(content) };
    const done = await save(() =>
      request<unknown>(
        id
          ? parseResponse(api.questions[":id"].$put({ param: { id }, json }))
          : parseResponse(api.questions.$post({ json })),
      ),
    );
    if (!done) return;
    await navigate({
      to: "/questions",
      search: { place: placeId ?? UNCATEGORIZED },
    });
  }

  return (
    <form
      className="flex flex-col gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        void saveAndLeave();
      }}
    >
      <ErrorMessage error={places.error} />
      <Lockable isLocked={isLocked} className="flex flex-col gap-6">
        <Card className="flex flex-col gap-4">
          <PlaceSelect
            places={places.data ?? []}
            value={placeId}
            onValueChange={(value) => {
              edited();
              setPlaceId(value);
            }}
          />
          <QuestionContentFields
            isSaved={question.id !== undefined}
            value={content}
            onChange={changeContent}
          />
        </Card>
        <Card size="flush" aria-label="Ölçütler">
          <CardBand>
            <CardTitle>Ölçütler (isteğe bağlı)</CardTitle>
          </CardBand>
          <div className="px-4 pt-4 pb-2">
            <CriteriaHint />
          </div>
          <CriteriaFields value={content} onChange={changeContent} />
        </Card>
      </Lockable>
      <ErrorMessage error={error} />
      <Button
        type="submit"
        variant="solid"
        className="self-start"
        disabled={isLocked}
      >
        Soruyu kaydet
      </Button>
    </form>
  );
}
