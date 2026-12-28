import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Button } from "@ui-sdk/react/button";
import { FieldLegend, FieldSet } from "@ui-sdk/react/field";
import { parseResponse } from "hono/client";
import { useState } from "react";
import type { QuestionInput } from "../../shared/schemas/question.ts";
import { criterionPoints, type CriterionKind } from "../../shared/scoring.ts";
import { api, request } from "../lib/api.ts";
import { formatPoints } from "../lib/format.ts";
import { CRITERION_KIND_OPTIONS } from "../lib/labels.ts";
import { moveItem } from "../lib/list.ts";
import { useOrganization, useOrgMutation } from "../lib/organization.ts";
import { categoriesQuery } from "../lib/queries.ts";
import { notBlank } from "../lib/validation.ts";
import { useUnsavedChanges } from "../lib/unsaved.ts";
import { ErrorMessage } from "./error-message.tsx";
import {
  NumberField,
  SelectField,
  TextareaField,
  TextField,
} from "./fields.tsx";
import { MoveButtons } from "./move-buttons.tsx";
import { Muted } from "./page.tsx";
import { AppLink } from "./app-link.tsx";

interface CriterionDraft {
  id: string;
  label: string;
  kind: CriterionKind;
  weight: number | null;
  maxCount: number | null;
}

interface QuestionEditorProps {
  question: {
    /** Missing for a new question. */
    id?: string;
    categoryId: string | null;
    text: string;
    modelAnswer: string | null;
    criteria: CriterionDraft[];
  };
}

let newCriteria = 0;

export function QuestionEditor({ question }: QuestionEditorProps) {
  const organization = useOrganization();
  const navigate = useNavigate();
  const unsavedRef = useUnsavedChanges();
  const categories = useQuery(categoriesQuery(organization.id));
  const [categoryId, setCategoryId] = useState(question.categoryId);
  const [text, setText] = useState(question.text);
  const [modelAnswer, setModelAnswer] = useState(question.modelAnswer ?? "");
  const [criteria, setCriteria] = useState(question.criteria);
  const save = useOrgMutation(async (json: QuestionInput) => {
    const { id } = question;
    await request<unknown>(
      id
        ? parseResponse(api.questions[":id"].$put({ param: { id }, json }))
        : parseResponse(api.questions.$post({ json })),
    );
  });

  const maxPoints = categories.data?.find(
    ({ id }) => id === categoryId,
  )?.maxPoints;
  const weights = criteria.map(({ weight }) => weight ?? 0);

  function changeCriteria(next: CriterionDraft[]) {
    unsavedRef.current = true;
    setCriteria(next);
  }
  const updateCriterion = (id: string, change: Partial<CriterionDraft>) =>
    changeCriteria(
      criteria.map((criterion) =>
        criterion.id === id ? { ...criterion, ...change } : criterion,
      ),
    );

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (!categoryId) return;
        const json: QuestionInput = {
          categoryId,
          text,
          modelAnswer,
          criteria: criteria.map(({ label, kind, weight, maxCount }) => {
            const base = { label, weight: weight ?? undefined };
            return kind === "count"
              ? { ...base, kind, maxCount: maxCount ?? 1 }
              : { ...base, kind };
          }),
        };
        save.mutate(json, {
          onSuccess: () => {
            unsavedRef.current = false;
            return navigate({
              to: "/questions",
              search: { category: categoryId },
            });
          },
        });
      }}
    >
      <ErrorMessage error={categories.error} />
      {categories.data?.length === 0 && (
        <p>
          Önce bir <AppLink to="/categories">kategori ekleyin</AppLink>.
        </p>
      )}
      <SelectField
        label="Kategori"
        items={(categories.data ?? []).map((category) => ({
          value: category.id,
          label: `${category.name} (${formatPoints(category.maxPoints)} puan)`,
        }))}
        value={categoryId}
        onValueChange={(value) => {
          unsavedRef.current = true;
          setCategoryId(value);
        }}
        required
      />
      <TextareaField
        label="Soru metni"
        value={text}
        onValueChange={(value: string) => {
          unsavedRef.current = true;
          setText(value);
        }}
        maxLength={5000}
        required
      />
      <TextareaField
        label="Örnek cevap (isteğe bağlı)"
        value={modelAnswer}
        onValueChange={(value: string) => {
          unsavedRef.current = true;
          setModelAnswer(value);
        }}
        maxLength={10_000}
      />

      <section className="flex flex-col gap-4">
        <h2 className="text-lg font-semibold">Ölçütler (isteğe bağlı)</h2>
        <Muted>
          Ölçüt eklerseniz puan işaretlerden hesaplanır. Eklemezseniz görevli
          puanı kendisi verir.
        </Muted>
        {criteria.map((criterion, index) => {
          const position = index + 1;
          return (
            <FieldSet
              key={criterion.id}
              className="flex flex-col gap-4 rounded-(--ui-radius) border border-(--ui-border) p-4"
            >
              <FieldLegend>
                {position}. ölçüt
                {maxPoints !== undefined &&
                  ` · ${formatPoints(criterionPoints(criterion.weight ?? 0, weights, maxPoints))} puan`}
              </FieldLegend>
              <TextField
                label={`${position}. ölçütün adı`}
                value={criterion.label}
                onValueChange={(label: string) =>
                  updateCriterion(criterion.id, { label })
                }
                autoComplete="off"
                {...notBlank}
              />
              <div className="flex flex-wrap items-start gap-4">
                <SelectField
                  label={`${position}. ölçütün türü`}
                  items={CRITERION_KIND_OPTIONS}
                  value={criterion.kind}
                  onValueChange={(kind) =>
                    kind &&
                    updateCriterion(criterion.id, {
                      kind: kind as CriterionKind,
                      maxCount:
                        kind === "count" ? (criterion.maxCount ?? 5) : null,
                    })
                  }
                />
                {criterion.kind === "count" && (
                  <NumberField
                    label={`${position}. ölçütün toplam sayısı`}
                    min={1}
                    max={100}
                    step={1}
                    value={criterion.maxCount}
                    onValueChange={(maxCount) =>
                      updateCriterion(criterion.id, { maxCount })
                    }
                  />
                )}
                <NumberField
                  label={`${position}. ölçütün ağırlığı`}
                  min={0.5}
                  max={100}
                  step={0.5}
                  value={criterion.weight}
                  onValueChange={(weight) =>
                    updateCriterion(criterion.id, { weight })
                  }
                />
              </div>
              <MoveButtons
                name={`${position}. ölçüt`}
                index={index}
                count={criteria.length}
                onMove={(to) => changeCriteria(moveItem(criteria, index, to))}
                onRemove={() =>
                  changeCriteria(
                    criteria.filter(({ id }) => id !== criterion.id),
                  )
                }
              />
            </FieldSet>
          );
        })}
        <Button
          className="self-start"
          disabled={criteria.length >= 50}
          onClick={() =>
            changeCriteria([
              ...criteria,
              {
                id: `new-${newCriteria++}`,
                label: "",
                kind: "yes_no",
                weight: 1,
                maxCount: null,
              },
            ])
          }
        >
          Ölçüt ekle
        </Button>
      </section>

      <ErrorMessage error={save.error} />
      <Button
        type="submit"
        data-variant="solid"
        className="self-start"
        disabled={save.isPending}
        focusableWhenDisabled
      >
        Soruyu kaydet
      </Button>
    </form>
  );
}
