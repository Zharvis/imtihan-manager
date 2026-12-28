import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@ui-sdk/react/alert-dialog";
import { Button } from "@ui-sdk/react/button";
import {
  Checkbox,
  CheckboxGroup,
  CheckboxIndicator,
} from "@ui-sdk/react/checkbox";
import { FieldLegend, FieldSet } from "@ui-sdk/react/field";
import { parseResponse } from "hono/client";
import { useState } from "react";
import { api, request } from "../lib/api.ts";
import { formatPoints } from "../lib/format.ts";
import { examProblemText } from "../lib/labels.ts";
import { moveItem } from "../lib/list.ts";
import { useOrgMutation } from "../lib/organization.ts";
import { notBlank } from "../lib/validation.ts";
import { useUnsavedChanges } from "../lib/unsaved.ts";
import { ErrorMessage } from "./error-message.tsx";
import { SelectField, TextField } from "./fields.tsx";
import { MoveButtons } from "./move-buttons.tsx";
import { Muted, PageHeader } from "./page.tsx";

interface SlotDraft {
  id: string;
  categoryId: string | null;
}

interface SectionDraft {
  id: string;
  title: string;
  slots: SlotDraft[];
}

interface ExamEditorProps {
  exam: {
    id: string;
    title: string;
    classIds: string[];
    sections: SectionDraft[];
  };
  classes: { id: string; name: string }[];
  categories: {
    id: string;
    name: string;
    maxPoints: number;
    activeQuestionCount: number;
  }[];
}

let newRows = 0;
const newId = () => `new-${newRows++}`;

export function ExamEditor({ exam, classes, categories }: ExamEditorProps) {
  const unsavedRef = useUnsavedChanges();
  const [title, setTitle] = useState(exam.title);
  const [classIds, setClassIds] = useState(exam.classIds);
  const [sections, setSections] = useState<SectionDraft[]>(exam.sections);
  const [confirming, setConfirming] = useState(false);
  const param = { id: exam.id };

  async function saveDraft() {
    // Changes made while this request runs stay unsaved.
    unsavedRef.current = false;
    try {
      await request(
        parseResponse(
          api.exams[":id"].$put({
            param,
            json: {
              title,
              classIds,
              sections: sections.map((section) => ({
                title: section.title,
                slots: section.slots.map(({ categoryId }) => ({ categoryId })),
              })),
            },
          }),
        ),
      );
    } catch (error) {
      unsavedRef.current = true;
      throw error;
    }
  }

  const save = useOrgMutation(saveDraft);
  const check = useOrgMutation(async () => {
    await saveDraft();
    return request(parseResponse(api.exams[":id"].check.$get({ param })));
  });
  const create = useOrgMutation(() =>
    request(parseResponse(api.exams[":id"].create.$post({ param }))),
  );

  function edited() {
    unsavedRef.current = true;
    save.reset();
    check.reset();
  }
  function changeSections(next: SectionDraft[]) {
    edited();
    setSections(next);
  }
  const updateSection = (id: string, change: Partial<SectionDraft>) =>
    changeSections(
      sections.map((section) =>
        section.id === id ? { ...section, ...change } : section,
      ),
    );

  const maxPoints = new Map(categories.map((c) => [c.id, c.maxPoints]));
  const total = sections
    .flatMap(({ slots }) => slots)
    .reduce((sum, slot) => sum + (maxPoints.get(slot.categoryId ?? "") ?? 0), 0);
  const isBusy = save.isPending || check.isPending || create.isPending;
  const warnings = check.data?.warnings ?? [];

  return (
    <form
      className="flex flex-col gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        const submitter = (event.nativeEvent as SubmitEvent).submitter;
        if (submitter?.dataset.action === "create") {
          check.mutate(undefined, {
            onSuccess: ({ problems }) => setConfirming(problems.length === 0),
          });
        } else {
          save.mutate();
        }
      }}
    >
      <PageHeader title="Sınav taslağı">
        <Muted>Toplam {formatPoints(total)} puan</Muted>
      </PageHeader>
      <TextField
        label="Sınav adı"
        value={title}
        onValueChange={(value: string) => {
          edited();
          setTitle(value);
        }}
        {...notBlank}
      />

      <FieldSet>
        <FieldLegend>Sınıflar</FieldLegend>
        {classes.length === 0 && <Muted>Henüz sınıf yok.</Muted>}
        <CheckboxGroup
          className="flex flex-row flex-wrap gap-4"
          value={classIds}
          onValueChange={(value) => {
            edited();
            setClassIds(value);
          }}
        >
          {classes.map(({ id, name }) => (
            <label key={id} className="flex items-center gap-2">
              <Checkbox value={id}>
                <CheckboxIndicator />
              </Checkbox>
              {name}
            </label>
          ))}
        </CheckboxGroup>
      </FieldSet>

      {sections.map((section, sectionIndex) => {
        const sectionName = `${sectionIndex + 1}. bölüm`;
        return (
          <FieldSet
            key={section.id}
            className="flex flex-col gap-4 rounded-(--ui-radius) border border-(--ui-border) p-4"
          >
            <FieldLegend>{sectionName}</FieldLegend>
            <TextField
              label={`${sectionName} adı`}
              value={section.title}
              onValueChange={(value: string) =>
                updateSection(section.id, { title: value })
              }
              {...notBlank}
            />
            <ol
              aria-label={`${sectionName} soruları`}
              className="flex flex-col gap-4"
            >
              {section.slots.map((slot, slotIndex) => {
                const slotName = `${sectionName}, ${slotIndex + 1}. soru`;
                const setSlots = (slots: SlotDraft[]) =>
                  updateSection(section.id, { slots });
                return (
                  <li key={slot.id} className="flex flex-wrap items-end gap-2">
                    <div className="grow">
                      <SelectField
                        label={`${slotName} kategorisi`}
                        items={categories.map((category) => ({
                          value: category.id,
                          label: `${category.name} (${formatPoints(category.maxPoints)} puan, ${category.activeQuestionCount} soru)`,
                        }))}
                        value={slot.categoryId}
                        onValueChange={(categoryId) =>
                          setSlots(
                            section.slots.map((other) =>
                              other.id === slot.id
                                ? { ...other, categoryId }
                                : other,
                            ),
                          )
                        }
                      />
                    </div>
                    <MoveButtons
                      name={slotName}
                      index={slotIndex}
                      count={section.slots.length}
                      onMove={(to) =>
                        setSlots(moveItem(section.slots, slotIndex, to))
                      }
                      onRemove={() =>
                        setSlots(
                          section.slots.filter(({ id }) => id !== slot.id),
                        )
                      }
                    />
                  </li>
                );
              })}
            </ol>
            <Button
              className="self-start"
              onClick={() =>
                updateSection(section.id, {
                  slots: [...section.slots, { id: newId(), categoryId: null }],
                })
              }
            >
              Soru sırası ekle
              <span className="sr-only"> {sectionName}</span>
            </Button>
            <MoveButtons
              name={sectionName}
              caption="Bölümün tamamı:"
              index={sectionIndex}
              count={sections.length}
              onMove={(to) =>
                changeSections(moveItem(sections, sectionIndex, to))
              }
              onRemove={() =>
                changeSections(sections.filter(({ id }) => id !== section.id))
              }
            />
          </FieldSet>
        );
      })}
      <Button
        className="self-start"
        onClick={() =>
          changeSections([
            ...sections,
            { id: newId(), title: `Bölüm ${sections.length + 1}`, slots: [] },
          ])
        }
      >
        Bölüm ekle
      </Button>

      {check.data && check.data.problems.length > 0 && (
        <div role="alert" className="text-(--ui-destructive)">
          <p>Sınavı oluşturmak için şunları giderin:</p>
          <ul className="list-inside list-disc">
            {check.data.problems.map((problem) => (
              <li key={JSON.stringify(problem)}>{examProblemText(problem)}</li>
            ))}
          </ul>
        </div>
      )}
      <ErrorMessage error={save.error ?? check.error ?? create.error} />
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" disabled={isBusy} focusableWhenDisabled>
          Taslağı kaydet
        </Button>
        <Button
          type="submit"
          data-variant="solid"
          data-action="create"
          disabled={isBusy}
          focusableWhenDisabled
        >
          Sınavı oluştur
        </Button>
        {save.isSuccess && <span role="status">Taslak kaydedildi.</span>}
      </div>

      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogBackdrop />
        <AlertDialogContent>
          <AlertDialogTitle>Sınav oluşturulsun mu?</AlertDialogTitle>
          <AlertDialogDescription>
            Sınav görevlilere açılır ve bir daha düzenlenemez.
          </AlertDialogDescription>
          {warnings.length > 0 && (
            <ul className="list-inside list-disc">
              {warnings.map(({ category }) => (
                <li key={category}>
                  “{category}” kategorisinde yedek soru yok; bu sorular
                  değiştirilemez.
                </li>
              ))}
            </ul>
          )}
          <div className="mt-4 flex justify-end gap-2">
            <AlertDialogClose>Vazgeç</AlertDialogClose>
            <AlertDialogClose
              value="confirm"
              data-variant="solid"
              data-agent-confirm={`“${title}” sınavını oluşturur ve kilitler`}
              onClick={() => create.mutate()}
            >
              Evet, oluştur
            </AlertDialogClose>
          </div>
        </AlertDialogContent>
      </AlertDialog>
    </form>
  );
}
