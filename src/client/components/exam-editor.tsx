import { parseResponse } from "hono/client";
import { useState } from "react";
import { SLOT_POINTS } from "../../shared/schemas/exam.ts";
import { api, request } from "../lib/api.ts";
import { formatPoints } from "../lib/format.ts";
import { examProblemText, slotList } from "../lib/labels.ts";
import { moveItem } from "../lib/list.ts";
import { useOrgMutation } from "../lib/organization.ts";
import type { BankQuestion, Place } from "../lib/places.ts";
import { notBlank } from "../lib/validation.ts";
import { useUnsavedChanges } from "../lib/unsaved.ts";
import { ErrorMessage } from "./error-message.tsx";
import { NumberField, TextField } from "./fields.tsx";
import { MoveButtons } from "./move-buttons.tsx";
import {
  AlertDialog,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
} from "./ui/alert-dialog.tsx";
import { Checkbox, CheckboxGroup } from "./ui/checkbox.tsx";
import { FieldLegend, FieldSet } from "./ui/field.tsx";
import { Message } from "./ui/status.tsx";
import { Muted, PageHeader } from "./page.tsx";
import { QuestionPicker } from "./question-picker.tsx";
import { Button } from "./ui/button.tsx";

interface SlotDraft {
  id: string;
  maxPoints: number | null;
  questionIds: string[];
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
  places: Place[];
  /** The active ones, which can be picked. */
  questions: BankQuestion[];
}

let newRows = 0;
const newId = () => `new-${newRows++}`;

const slotNames = (section: number, slot: number) =>
  `${section + 1}. bölüm, ${slot + 1}. soru`;

export function ExamEditor({
  exam,
  classes,
  places,
  questions,
}: ExamEditorProps) {
  const unsavedRef = useUnsavedChanges();
  const [title, setTitle] = useState(exam.title);
  const [classIds, setClassIds] = useState(exam.classIds);
  const [sections, setSections] = useState<SectionDraft[]>(exam.sections);
  const [confirming, setConfirming] = useState(false);
  const [pickingId, setPickingId] = useState<string | null>(null);
  // Apart from the ID, so the dialog keeps its content while it fades out.
  const [pickerOpen, setPickerOpen] = useState(false);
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
                slots: section.slots.map(({ maxPoints, questionIds }) => ({
                  maxPoints,
                  questionIds,
                })),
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

  const updateSlot = (id: string, change: Partial<SlotDraft>) =>
    changeSections(
      sections.map((section) => ({
        ...section,
        slots: section.slots.map((slot) =>
          slot.id === id ? { ...slot, ...change } : slot,
        ),
      })),
    );
  const picking = sections
    .flatMap(({ slots }, sectionIndex) =>
      slots.map((slot, slotIndex) => ({
        ...slot,
        name: slotNames(sectionIndex, slotIndex),
      })),
    )
    .find(({ id }) => id === pickingId);

  const total = sections
    .flatMap(({ slots }) => slots)
    .reduce((sum, slot) => sum + (slot.maxPoints ?? 0), 0);
  const isBusy = save.isPending || check.isPending || create.isPending;
  const warnings = check.data?.warnings ?? [];

  return (
    <>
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
                <Checkbox value={id} />
                <bdi>{name}</bdi>
              </label>
            ))}
          </CheckboxGroup>
        </FieldSet>

        {sections.map((section, sectionIndex) => {
          const sectionName = `${sectionIndex + 1}. bölüm`;
          return (
            <FieldSet
              key={section.id}
              card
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
                  const slotName = slotNames(sectionIndex, slotIndex);
                  const setSlots = (slots: SlotDraft[]) =>
                    updateSection(section.id, { slots });
                  return (
                    <li
                      key={slot.id}
                      className="flex flex-wrap items-end gap-x-4 gap-y-2"
                    >
                      <NumberField
                        label={`${slotName} puanı`}
                        required={false}
                        {...SLOT_POINTS}
                        value={slot.maxPoints}
                        onValueChange={(maxPoints) =>
                          updateSlot(slot.id, { maxPoints })
                        }
                      />
                      <div className="flex grow flex-wrap items-center gap-2">
                        <Button
                          onClick={() => {
                            setPickingId(slot.id);
                            setPickerOpen(true);
                          }}
                        >
                          Soru seç<span className="sr-only"> {slotName}</span>
                        </Button>
                        <PickedQuestions
                          ids={slot.questionIds}
                          questions={questions}
                        />
                      </div>
                      <Button
                        disabled={section.slots.length >= 100}
                        onClick={() =>
                          setSlots(
                            section.slots.toSpliced(slotIndex + 1, 0, {
                              ...slot,
                              id: newId(),
                            }),
                          )
                        }
                      >
                        Çoğalt<span className="sr-only"> {slotName}</span>
                      </Button>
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
                    slots: [...section.slots, { id: newId(), maxPoints: null, questionIds: [] }],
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
          <Message status="danger" role="alert">
            <p>Sınavı oluşturmak için şunları giderin:</p>
            <ul className="list-inside list-disc">
              {check.data.problems.map((problem) => (
                <li key={JSON.stringify(problem)}>{examProblemText(problem)}</li>
              ))}
            </ul>
          </Message>
        )}
        <ErrorMessage error={save.error ?? check.error ?? create.error} />
        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" disabled={isBusy}>
            Taslağı kaydet
          </Button>
          <Button
            type="submit"
            variant="solid"
            data-action="create"
            disabled={isBusy}
          >
            Sınavı oluştur
          </Button>
          {save.isSuccess && <span role="status" className="text-(--ui-muted-foreground)">Taslak kaydedildi.</span>}
        </div>

        <AlertDialog open={confirming} onOpenChange={setConfirming}>
          <AlertDialogContent>
            <AlertDialogTitle>Sınav oluşturulsun mu?</AlertDialogTitle>
            <AlertDialogDescription>
              Sınav görevlilere açılır ve bir daha düzenlenemez.
            </AlertDialogDescription>
            {warnings.length > 0 && (
              <p>
                Yedek soru yok, çekilen soru değiştirilemez: {slotList(warnings)}.
              </p>
            )}
            <AlertDialogFooter>
              <AlertDialogClose>Vazgeç</AlertDialogClose>
              <AlertDialogClose
                value="confirm"
                variant="solid"
                data-agent-confirm={`“${title}” sınavını oluşturur ve kilitler`}
                onClick={() => create.mutate()}
              >
                Evet, oluştur
              </AlertDialogClose>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </form>
      {/* Outside the form, so Enter in its search box doesn't save the draft. */}
      <QuestionPicker
        open={pickerOpen}
        slot={picking}
        places={places}
        questions={questions}
        onChange={(questionIds) =>
          pickingId && updateSlot(pickingId, { questionIds })
        }
        onClose={() => setPickerOpen(false)}
      />
    </>
  );
}

function PickedQuestions({
  ids,
  questions,
}: {
  ids: string[];
  questions: BankQuestion[];
}) {
  const picks = new Set(ids);
  const picked = questions.filter(({ id }) => picks.has(id));
  const archived = ids.length - picked.length;
  return (
    <Muted className="min-w-0 wrap-anywhere">
      {picked.length === 1 ? (
        <bdi>{picked[0]!.text}</bdi>
      ) : (
        `${picked.length} soru seçili`
      )}
      {archived > 0 && ` · ${archived} arşivlenmiş soru çekilmez`}
    </Muted>
  );
}
