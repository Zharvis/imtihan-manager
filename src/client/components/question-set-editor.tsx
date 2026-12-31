import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { parseResponse } from "hono/client";
import { useState } from "react";
import type { NumberRange } from "../../shared/number-question.ts";
import type { QuestionType } from "../../shared/schemas/question.ts";
import {
  SET_LENGTH,
  type QuestionSetInput,
} from "../../shared/schemas/question-set.ts";
import { api, request } from "../lib/api.ts";
import { moveItem } from "../lib/list.ts";
import { useOrganization } from "../lib/organization.ts";
import { UNCATEGORIZED } from "../lib/places.ts";
import { placesQuery } from "../lib/queries.ts";
import {
  contentInput,
  EMPTY_CONTENT,
  type CriterionDraft,
  type QuestionContent,
} from "../lib/question-content.ts";
import { useEditSession } from "../lib/use-edit-session.ts";
import { ErrorMessage } from "./error-message.tsx";
import { TextField } from "./fields.tsx";
import { Lockable } from "./lockable.tsx";
import { PlaceSelect } from "./question-browser.tsx";
import {
  CriteriaFields,
  CriteriaHint,
  QuestionContentFields,
} from "./question-content.tsx";
import { RowMenu } from "./row-menu.tsx";
import { Button } from "./ui/button.tsx";
import { Card, CardBand, CardTitle } from "./ui/card.tsx";
import { PlusIcon } from "./ui/icons.tsx";

interface QuestionSetEditorProps {
  set: {
    /** Missing for a new set. */
    id?: string;
    placeId: string | null;
    title: string | null;
    questions: ({
      id: string;
      type: QuestionType;
      text: string;
      modelAnswer: string | null;
      criteria: CriterionDraft[];
    } & NumberRange)[];
  };
}

interface QuestionDraft extends QuestionContent {
  key: string;
  /** Missing for a new question. */
  id?: string;
}

let newQuestions = 0;
const emptyQuestion = (): QuestionDraft => ({
  key: `new-${newQuestions++}`,
  ...EMPTY_CONTENT,
});

export function QuestionSetEditor({ set }: QuestionSetEditorProps) {
  const organization = useOrganization();
  const navigate = useNavigate();
  const { isSaving, error, saved, edited, save } = useEditSession();
  // Also once saved, while the next page loads.
  const isLocked = isSaving || saved !== null;
  const places = useQuery(placesQuery(organization.id));
  const [placeId, setPlaceId] = useState(set.placeId);
  const [title, setTitle] = useState(set.title ?? "");
  const [questions, setQuestions] = useState<QuestionDraft[]>(() =>
    set.questions.length > 0
      ? set.questions.map((question) => ({
          ...question,
          key: question.id,
          modelAnswer: question.modelAnswer ?? "",
        }))
      : Array.from({ length: SET_LENGTH.min }, emptyQuestion),
  );
  async function saveAndLeave() {
    const { id } = set;
    const json: QuestionSetInput = {
      placeId,
      title,
      questions: questions.map((question) => ({
        id: question.id,
        ...contentInput(question),
      })),
    };
    const done = await save(() =>
      request<unknown>(
        id
          ? parseResponse(
              api["question-sets"][":id"].$put({ param: { id }, json }),
            )
          : parseResponse(api["question-sets"].$post({ json })),
      ),
    );
    if (!done) return;
    await navigate({
      to: "/questions",
      search: { place: placeId ?? UNCATEGORIZED },
    });
  }

  function changeQuestions(next: QuestionDraft[]) {
    edited();
    setQuestions(next);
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
          <TextField
            label="Setin adı (isteğe bağlı)"
            description="Boş bırakırsanız set ilk sorusuyla gösterilir."
            autoComplete="off"
            maxLength={200}
            value={title}
            onValueChange={(value: string) => {
              edited();
              setTitle(value);
            }}
          />
        </Card>
        <CriteriaHint />

        {questions.map((question, index) => {
          const name = `${index + 1}. soru`;
          const change = (content: QuestionContent) =>
            changeQuestions(
              questions.map((other) =>
                other.key === question.key ? { ...other, ...content } : other,
              ),
            );
          return (
            <Card key={question.key} size="flush" aria-label={name}>
              <CardBand className="justify-between">
                <CardTitle>{name}</CardTitle>
                <RowMenu
                  name={name}
                  index={index}
                  count={questions.length}
                  removeDisabled={questions.length <= SET_LENGTH.min}
                  onMove={(to) => changeQuestions(moveItem(questions, index, to))}
                  onRemove={() =>
                    changeQuestions(
                      questions.filter(({ key }) => key !== question.key),
                    )
                  }
                />
              </CardBand>
              <div className="flex flex-col gap-4 p-4">
                <QuestionContentFields
                  name={name}
                  isSaved={question.id !== undefined}
                  value={question}
                  onChange={change}
                />
              </div>
              <div className="border-t border-(--ui-border)">
                <h3 className="px-4 pt-3 text-sm font-semibold">
                  Ölçütler (isteğe bağlı)
                </h3>
                <CriteriaFields name={name} value={question} onChange={change} />
              </div>
            </Card>
          );
        })}
        <Button
          variant="quiet"
          className="self-start"
          disabled={questions.length >= SET_LENGTH.max}
          onClick={() => changeQuestions([...questions, emptyQuestion()])}
        >
          <PlusIcon />
          Sete soru ekle
        </Button>
      </Lockable>
      <ErrorMessage error={error} />
      <Button
        type="submit"
        variant="solid"
        className="self-start"
        disabled={isLocked}
      >
        Seti kaydet
      </Button>
    </form>
  );
}
