import { criterionPoints, type CriterionKind } from "../../shared/scoring.ts";
import { formatPercent } from "../lib/format.ts";
import { CRITERION_KIND_OPTIONS } from "../lib/labels.ts";
import { moveItem } from "../lib/list.ts";
import { notBlank } from "../lib/validation.ts";
import type {
  CriterionDraft,
  QuestionContent,
} from "../lib/question-content.ts";
import {
  NumberField,
  SelectField,
  TextareaField,
  TextField,
} from "./fields.tsx";
import { MoveButtons } from "./move-buttons.tsx";
import { Muted, SectionTitle } from "./page.tsx";
import { Button } from "./ui/button.tsx";
import { FieldLegend, FieldSet } from "./ui/field.tsx";

let newCriteria = 0;

interface QuestionContentFieldsProps {
  /** Tells a set's questions apart, like "2. soru". */
  name?: string;
  value: QuestionContent;
  onChange: (value: QuestionContent) => void;
}

/** A question's text, model answer and criteria. */
export function QuestionContentFields({
  name,
  value,
  onChange,
}: QuestionContentFieldsProps) {
  const { criteria } = value;
  const prefix = name ? `${name}, ` : "";
  const weights = criteria.map(({ weight }) => weight ?? 0);
  const changeCriteria = (next: CriterionDraft[]) =>
    onChange({ ...value, criteria: next });
  const updateCriterion = (id: string, change: Partial<CriterionDraft>) =>
    changeCriteria(
      criteria.map((criterion) =>
        criterion.id === id ? { ...criterion, ...change } : criterion,
      ),
    );

  return (
    <>
      <TextareaField
        label={name ? `${name} metni` : "Soru metni"}
        value={value.text}
        onValueChange={(text: string) => onChange({ ...value, text })}
        maxLength={5000}
        required
      />
      <TextareaField
        label={
          name
            ? `${name} için örnek cevap (isteğe bağlı)`
            : "Örnek cevap (isteğe bağlı)"
        }
        value={value.modelAnswer}
        onValueChange={(modelAnswer: string) =>
          onChange({ ...value, modelAnswer })
        }
        maxLength={10_000}
      />

      <section className="flex flex-col gap-4">
        {name ? (
          <h3 className="text-sm font-semibold">Ölçütler (isteğe bağlı)</h3>
        ) : (
          <>
            <SectionTitle>Ölçütler (isteğe bağlı)</SectionTitle>
            <CriteriaHint />
          </>
        )}
        {criteria.map((criterion, index) => {
          const position = index + 1;
          return (
            <FieldSet key={criterion.id} card>
              <FieldLegend>
                {position}. ölçüt
                {` · ${formatPercent(criterionPoints(criterion.weight ?? 0, weights, 100))}`}
              </FieldLegend>
              <TextField
                label={`${prefix}${position}. ölçütün adı`}
                value={criterion.label}
                onValueChange={(label: string) =>
                  updateCriterion(criterion.id, { label })
                }
                autoComplete="off"
                {...notBlank}
              />
              <div className="flex flex-wrap items-start gap-4">
                <SelectField
                  label={`${prefix}${position}. ölçütün türü`}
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
                    label={`${prefix}${position}. ölçütün toplam sayısı`}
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
                  label={`${prefix}${position}. ölçütün ağırlığı`}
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
                name={`${prefix}${position}. ölçüt`}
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
          Ölçüt ekle{name && <span className="sr-only"> {name}</span>}
        </Button>
      </section>
    </>
  );
}

export function CriteriaHint() {
  return (
    <Muted>
      Ölçüt eklerseniz puan işaretlerden hesaplanır. Yüzdeler, sınavda soruya
      verilen puandan alınan payı gösterir. Eklemezseniz görevli puanı kendisi
      verir.
    </Muted>
  );
}
