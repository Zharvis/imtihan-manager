import {
  NUMBER_LIMITS,
  NUMBER_PLACEHOLDER,
} from "../../shared/number-question.ts";
import {
  hasNumber,
  hasRange,
  type QuestionType,
} from "../../shared/schemas/question.ts";
import { criterionPoints, type CriterionKind } from "../../shared/scoring.ts";
import { formatPercent } from "../lib/format.ts";
import { CRITERION_KIND_OPTIONS, QUESTION_TYPE_OPTIONS } from "../lib/labels.ts";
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
import { Muted } from "./page.tsx";
import { RowMenu } from "./row-menu.tsx";
import { Button } from "./ui/button.tsx";
import { cn } from "./ui/cn.ts";
import { PlusIcon } from "./ui/icons.tsx";

let newCriteria = 0;

interface QuestionContentFieldsProps {
  /** Tells a set's questions apart, like "2. soru". */
  name?: string;
  /** A saved question keeps its type. */
  isSaved: boolean;
  value: QuestionContent;
  onChange: (value: QuestionContent) => void;
}

/** A question's type, text and model answer. */
export function QuestionContentFields({
  name,
  isSaved,
  value,
  onChange,
}: QuestionContentFieldsProps) {
  const { type } = value;
  const isNumber = type === "number";
  const insertNumber = (label: string) => ({
    label: (
      <>
        {label}
        {name && <span className="sr-only"> {name}</span>}
      </>
    ),
    text: NUMBER_PLACEHOLDER,
  });
  return (
    <>
      {isSaved ? (
        <p>
          Soru türü:{" "}
          {QUESTION_TYPE_OPTIONS.find((option) => option.value === type)?.label}{" "}
          <Muted>(kaydedilen sorunun türü değişmez)</Muted>
        </p>
      ) : (
        <SelectField
          label={name ? `${name} türü` : "Soru türü"}
          visibleLabel={name && "Soru türü"}
          items={QUESTION_TYPE_OPTIONS}
          value={type}
          onValueChange={(next) =>
            next && onChange({ ...value, type: next as QuestionType })
          }
        />
      )}
      {isNumber && (
        <Muted className="block max-w-prose">
          Her öğrenciye aşağıdaki aralıktan rastgele bir sayı çekilir ve{" "}
          {NUMBER_PLACEHOLDER} yazan yerde gösterilir. En küçük ve en büyük sayı
          da çıkabilir.
        </Muted>
      )}
      <TextareaField
        label={name ? `${name} metni` : "Soru metni"}
        visibleLabel={name && "Soru metni"}
        value={value.text}
        onValueChange={(text: string) => onChange({ ...value, text })}
        maxLength={5000}
        required
        problem={
          hasNumber(value)
            ? null
            : `Sayının çıkacağı yere ${NUMBER_PLACEHOLDER} ekleyin.`
        }
        insert={
          isNumber
            ? insertNumber("Metne sayı ekle")
            : undefined
        }
      />
      {isNumber && (
        <div className="flex flex-wrap items-start gap-4">
          <NumberField
            label={name ? `${name}, en küçük sayı` : "En küçük sayı"}
            visibleLabel={name && "En küçük sayı"}
            {...NUMBER_LIMITS}
            step={1}
            value={value.minNumber}
            onValueChange={(minNumber) => onChange({ ...value, minNumber })}
          />
          <NumberField
            label={name ? `${name}, en büyük sayı` : "En büyük sayı"}
            visibleLabel={name && "En büyük sayı"}
            {...NUMBER_LIMITS}
            step={1}
            value={value.maxNumber}
            onValueChange={(maxNumber) => onChange({ ...value, maxNumber })}
            problem={
              value.minNumber === null ||
              value.maxNumber === null ||
              hasRange(value)
                ? null
                : "En küçük sayıdan büyük olmalı."
            }
          />
        </div>
      )}
      <TextareaField
        label={
          name
            ? `${name} için örnek cevap (isteğe bağlı)`
            : "Örnek cevap (isteğe bağlı)"
        }
        visibleLabel={name && "Örnek cevap (isteğe bağlı)"}
        value={value.modelAnswer}
        onValueChange={(modelAnswer: string) =>
          onChange({ ...value, modelAnswer })
        }
        maxLength={10_000}
        insert={
          isNumber
            ? insertNumber("Örnek cevaba sayı ekle")
            : undefined
        }
      />
    </>
  );
}

const ROW_COLUMNS =
  "grid grid-cols-2 items-start gap-x-3 gap-y-3 sm:grid-cols-[minmax(0,1fr)_10rem_6rem]";

/** The criteria of a question, one row each. */
export function CriteriaFields({
  name,
  value,
  onChange,
}: Omit<QuestionContentFieldsProps, "isSaved">) {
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
      {criteria.length > 0 && (
        <ol
          aria-label={`${prefix}ölçütler`}
          className="divide-y divide-(--ui-border)"
        >
          {criteria.map((criterion, index) => {
            const position = `${index + 1}. ölçüt`;
            const label = `${prefix}${position}`;
            return (
              <li key={criterion.id} className="flex flex-col gap-2 p-4 pt-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold tabular-nums">
                    {position}
                    {` · ${formatPercent(criterionPoints(criterion.weight ?? 0, weights, 100))}`}
                  </h3>
                  <RowMenu
                    name={label}
                    index={index}
                    count={criteria.length}
                    onMove={(to) =>
                      changeCriteria(moveItem(criteria, index, to))
                    }
                    onRemove={() =>
                      changeCriteria(
                        criteria.filter(({ id }) => id !== criterion.id),
                      )
                    }
                  />
                </div>
                <div
                  className={cn(
                    ROW_COLUMNS,
                    criterion.kind === "count" &&
                      "sm:grid-cols-[minmax(0,1fr)_10rem_7rem_6rem]",
                  )}
                >
                  <div className="col-span-2 sm:col-span-1">
                    <TextField
                      label={`${label}ün adı`}
                      visibleLabel="Adı"
                      value={criterion.label}
                      onValueChange={(next: string) =>
                        updateCriterion(criterion.id, { label: next })
                      }
                      autoComplete="off"
                      {...notBlank}
                    />
                  </div>
                  <SelectField
                    label={`${label}ün türü`}
                    visibleLabel="Türü"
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
                      compact
                      label={`${label}ün toplam sayısı`}
                      visibleLabel="Toplam sayısı"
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
                    compact
                    label={`${label}ün ağırlığı`}
                    visibleLabel="Ağırlığı"
                    min={0.5}
                    max={100}
                    step={0.5}
                    value={criterion.weight}
                    onValueChange={(weight) =>
                      updateCriterion(criterion.id, { weight })
                    }
                  />
                </div>
              </li>
            );
          })}
        </ol>
      )}
      <div
        className={cn(
          "px-1 py-2",
          criteria.length > 0 && "border-t border-(--ui-border)",
        )}
      >
        <Button
          variant="quiet"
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
          <PlusIcon />
          Ölçüt ekle{name && <span className="sr-only"> {name}</span>}
        </Button>
      </div>
    </>
  );
}

export function CriteriaHint() {
  return (
    <Muted className="block max-w-prose">
      Ölçüt eklerseniz puan işaretlerden hesaplanır. Yüzdeler, sınavda soruya
      verilen puandan alınan payı gösterir. Eklemezseniz görevli puanı kendisi
      verir.
    </Muted>
  );
}
