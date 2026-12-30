import { parseResponse } from "hono/client";
import { useState } from "react";
import { findOwner } from "../../shared/fixed-slots.ts";
import {
  countSlots,
  HEADING_LENGTH,
  MAX_SLOTS,
} from "../../shared/schemas/exam.ts";
import { SET_LENGTH } from "../../shared/schemas/question-set.ts";
import { isFixed, isLinked } from "../../shared/slot-kinds.ts";
import { api, request } from "../lib/api.ts";
import { formatPoints } from "../lib/format.ts";
import {
  examProblemText,
  linkList,
  slotList,
  slotRange,
} from "../lib/labels.ts";
import { moveItem } from "../lib/list.ts";
import { useOrgMutation } from "../lib/organization.ts";
import type { ArchivableQuestion, BankSet, Place } from "../lib/places.ts";
import {
  NEW_SLOT_POINTS,
  slotMaximum,
  withNumbers,
  type SlotPoints,
} from "../lib/slots.ts";
import { notBlank } from "../lib/validation.ts";
import { useUnsavedChanges } from "../lib/unsaved.ts";
import { ErrorMessage } from "./error-message.tsx";
import { SelectField, TextField } from "./fields.tsx";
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
import { Badge, Message } from "./ui/status.tsx";
import { Muted, PageHeader } from "./page.tsx";
import { SlotPointsFields } from "./slot-points.tsx";
import { QuestionPicker, type PickerRow } from "./question-picker.tsx";
import { Button } from "./ui/button.tsx";

interface SlotDraft extends SlotPoints {
  id: string;
  questionIds: string[];
}

/** Linked slots, which one question set fills. */
interface LinkDraft {
  id: string;
  linkedPoints: SlotPoints[];
  setIds: string[];
}

/** A fixed slot, which asks every student its heading. */
interface FixedDraft extends SlotPoints {
  id: string;
  heading: string;
}

type ItemDraft = SlotDraft | LinkDraft | FixedDraft;

interface SectionDraft {
  id: string;
  title: string;
  slots: ItemDraft[];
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
  // Archived ones too, so that a picked one can still be taken out of its slot.
  questions: ArchivableQuestion[];
  sets: BankSet[];
}

let newRows = 0;
const newId = () => `new-${newRows++}`;

const NEW_LINK_LENGTH = 3;

const slotNames = (section: number, slot: number) =>
  `${section + 1}. bölüm, ${slot}. soru`;
const itemName = (section: number, first: number, item: ItemDraft) =>
  isLinked(item)
    ? `${section + 1}. bölüm, ${slotRange(first, item.linkedPoints.length)} soru`
    : slotNames(section, first);

const savedPoints = ({ minPoints, maxPoints }: SlotPoints) => ({
  minPoints: minPoints ?? 0,
  maxPoints,
});

const savedSlot = (item: ItemDraft) =>
  isLinked(item)
    ? { linkedPoints: item.linkedPoints.map(savedPoints), setIds: item.setIds }
    : {
        ...savedPoints(item),
        ...(isFixed(item)
          ? { heading: item.heading }
          : { questionIds: item.questionIds }),
      };

/** What a fixed slot belongs to, which follows from the order. */
function ownerText(numbered: { slot: ItemDraft; first: number }[], index: number) {
  const owner = findOwner(numbered, index, ({ slot }) => isFixed(slot));
  if (!owner) return "Başka soruya bağlı değil.";
  return isLinked(owner.slot)
    ? `${slotRange(owner.first, owner.slot.linkedPoints.length)} sorulardaki sete bağlı.`
    : `${owner.first}. soruya bağlı.`;
}

const ARCHIVED_NOTE = "arşivde, çekilmez";

/** The active questions, and picked ones that are archived, to take out. */
const questionRows = (
  questions: ArchivableQuestion[],
  { questionIds }: SlotDraft,
): PickerRow[] =>
  questions
    .filter(({ id, archived }) => !archived || questionIds.includes(id))
    .map((question) =>
      question.archived ? { ...question, note: ARCHIVED_NOTE } : question,
    );

/** The sets that fill these slots, and picked ones that can't, to take out. */
const setRows = (sets: BankSet[], link: LinkDraft): PickerRow[] =>
  sets.flatMap((set) => {
    const fits = set.length === link.linkedPoints.length;
    if (!link.setIds.includes(set.id) && (!fits || set.archived)) return [];
    return {
      ...set,
      note: [
        `${set.length} soru`,
        !fits && "bu sıralara uymuyor",
        set.archived && ARCHIVED_NOTE,
      ]
        .filter(Boolean)
        .join(" · "),
    };
  });

export function ExamEditor({
  exam,
  classes,
  places,
  questions,
  sets,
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
                slots: section.slots.map(savedSlot),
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

  const updateSlot = (id: string, update: (slot: ItemDraft) => ItemDraft) =>
    changeSections(
      sections.map((section) => ({
        ...section,
        slots: section.slots.map((slot) =>
          slot.id === id ? update(slot) : slot,
        ),
      })),
    );
  const picking = sections
    .flatMap(({ slots }, sectionIndex) =>
      withNumbers(slots).flatMap(({ slot, first }) =>
        isFixed(slot)
          ? []
          : { slot, name: itemName(sectionIndex, first, slot) },
      ),
    )
    .find(({ slot }) => slot.id === pickingId);

  const total = sections
    .flatMap(({ slots }) => slots)
    .reduce((sum, slot) => sum + slotMaximum(slot), 0);
  const isBusy = save.isPending || check.isPending || create.isPending;
  const warnings = check.data?.warnings ?? [];
  const slotWarnings = warnings.filter(
    (warning) => warning.code === "no_reroll_questions",
  );
  const setWarnings = warnings.filter(
    (warning) => warning.code === "no_reroll_sets",
  );
  const openPicker = (id: string) => {
    setPickingId(id);
    setPickerOpen(true);
  };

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

        {sections.length > 0 && (
          <Muted className="block max-w-prose">
            En düşük puanı boş bırakırsanız 0 sayılır.
          </Muted>
        )}
        {sections.map((section, sectionIndex) => {
          const sectionName = `${sectionIndex + 1}. bölüm`;
          const slotCount = countSlots(section.slots);
          const numbered = withNumbers(section.slots);
          const setSlots = (slots: ItemDraft[]) =>
            updateSection(section.id, { slots });
          const addSlot = (slot: ItemDraft) =>
            setSlots([...section.slots, slot]);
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
                {numbered.map(({ slot, first }, slotIndex) => {
                  const slotName = itemName(sectionIndex, first, slot);
                  return (
                    <li
                      key={slot.id}
                      className="flex flex-wrap items-end gap-x-4 gap-y-2"
                    >
                      {isLinked(slot) ? (
                        <LinkFields
                          name={slotName}
                          section={sectionIndex}
                          first={first}
                          link={slot}
                          sets={sets}
                          maxLength={
                            MAX_SLOTS - slotCount + slot.linkedPoints.length
                          }
                          onChange={(change) =>
                            updateSlot(slot.id, () => ({ ...slot, ...change }))
                          }
                          onPick={() => openPicker(slot.id)}
                        />
                      ) : isFixed(slot) ? (
                        <FixedFields
                          name={slotName}
                          slot={slot}
                          owner={ownerText(numbered, slotIndex)}
                          onChange={(change) =>
                            updateSlot(slot.id, () => ({ ...slot, ...change }))
                          }
                        />
                      ) : (
                        <>
                          <SlotPointsFields
                            name={slotName}
                            value={slot}
                            onChange={(points) =>
                              updateSlot(slot.id, () => ({ ...slot, ...points }))
                            }
                          />
                          <div className="flex grow flex-wrap items-center gap-2">
                            <Button onClick={() => openPicker(slot.id)}>
                              Soru seç
                              <span className="sr-only"> {slotName}</span>
                            </Button>
                            <PickedQuestions
                              ids={slot.questionIds}
                              questions={questions}
                            />
                          </div>
                        </>
                      )}
                      <Button
                        disabled={slotCount + countSlots([slot]) > MAX_SLOTS}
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
              <div className="flex flex-wrap gap-2">
                <Button
                  disabled={slotCount >= MAX_SLOTS}
                  onClick={() =>
                    addSlot({ id: newId(), ...NEW_SLOT_POINTS, questionIds: [] })
                  }
                >
                  Soru sırası ekle
                  <span className="sr-only"> {sectionName}</span>
                </Button>
                <Button
                  disabled={slotCount + NEW_LINK_LENGTH > MAX_SLOTS}
                  onClick={() =>
                    addSlot({
                      id: newId(),
                      linkedPoints: Array<SlotPoints>(NEW_LINK_LENGTH).fill(
                        NEW_SLOT_POINTS,
                      ),
                      setIds: [],
                    })
                  }
                >
                  Soru seti için sıra ekle
                  <span className="sr-only"> {sectionName}</span>
                </Button>
                <Button
                  disabled={slotCount >= MAX_SLOTS}
                  onClick={() =>
                    addSlot({ id: newId(), ...NEW_SLOT_POINTS, heading: "" })
                  }
                >
                  Sabit soru ekle
                  <span className="sr-only"> {sectionName}</span>
                </Button>
              </div>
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
            {slotWarnings.length > 0 && (
              <p>
                Yedek soru yok, çekilen soru değiştirilemez:{" "}
                {slotList(slotWarnings)}.
              </p>
            )}
            {setWarnings.length > 0 && (
              <p>
                Yedek soru seti yok, çekilen set değiştirilemez:{" "}
                {linkList(setWarnings)}.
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
        slot={
          picking && {
            name: picking.name,
            pickedIds:
              isLinked(picking.slot)
                ? picking.slot.setIds
                : picking.slot.questionIds,
          }
        }
        places={places}
        kind={picking && isLinked(picking.slot) ? "set" : "question"}
        questions={
          !picking
            ? []
            : isLinked(picking.slot)
              ? setRows(sets, picking.slot)
              : questionRows(questions, picking.slot)
        }
        onChange={(ids) =>
          pickingId &&
          updateSlot(pickingId, (slot) =>
            isLinked(slot)
              ? { ...slot, setIds: ids }
              : { ...slot, questionIds: ids },
          )
        }
        onClose={() => setPickerOpen(false)}
      />
    </>
  );
}

function FixedFields({
  name,
  slot,
  owner,
  onChange,
}: {
  name: string;
  slot: FixedDraft;
  /** What it belongs to, as a sentence. */
  owner: string;
  onChange: (change: Partial<FixedDraft>) => void;
}) {
  return (
    <div
      role="group"
      aria-label={`${name}: sabit soru`}
      className="flex w-full flex-col gap-2"
    >
      <TextField
        label={`${name} başlığı`}
        description={`Sabit soru: her öğrenciye aynısı sorulur. ${owner}`}
        maxLength={HEADING_LENGTH}
        value={slot.heading}
        onValueChange={(heading: string) => onChange({ heading })}
      />
      <SlotPointsFields name={name} value={slot} onChange={onChange} />
    </div>
  );
}

function LinkFields({
  name,
  section,
  first,
  link,
  sets,
  maxLength,
  onChange,
  onPick,
}: {
  name: string;
  section: number;
  /** The number of the first of its questions in the section. */
  first: number;
  link: LinkDraft;
  sets: BankSet[];
  /** As many as the section still has room for. */
  maxLength: number;
  onChange: (change: Partial<LinkDraft>) => void;
  onPick: () => void;
}) {
  const { linkedPoints } = link;
  const picks = new Set(link.setIds);
  const picked = sets.filter(({ id }) => picks.has(id));
  const active = picked.filter(({ archived }) => !archived);
  const archived = picked.length - active.length;
  const misfits = picked.filter(({ length }) => length !== linkedPoints.length);
  const lengths = Math.min(SET_LENGTH.max, maxLength) - SET_LENGTH.min + 1;
  return (
    <div
      role="group"
      aria-label={`${name}: soru seti`}
      className="flex w-full flex-col gap-2"
    >
      <div className="flex">
        <SelectField
          label={`${name}: setteki soru sayısı`}
          items={Array.from({ length: lengths }, (_, index) => {
            const value = String(index + SET_LENGTH.min);
            return { value, label: value };
          })}
          value={String(linkedPoints.length)}
          onValueChange={(value) =>
            value &&
            onChange({
              linkedPoints: Array.from(
                { length: Number(value) },
                (_, index) => linkedPoints[index] ?? NEW_SLOT_POINTS,
              ),
            })
          }
        />
      </div>
      {linkedPoints.map((points, index) => (
        <SlotPointsFields
          // The points belong to the position, not to a question.
          key={index}
          name={slotNames(section, first + index)}
          value={points}
          onChange={(value) =>
            onChange({ linkedPoints: linkedPoints.with(index, value) })
          }
        />
      ))}
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={onPick}>
          Soru seti seç<span className="sr-only"> {name}</span>
        </Button>
        <Muted className="min-w-0 wrap-anywhere">
          {active.length === 1 ? (
            <bdi>{active[0]!.text}</bdi>
          ) : (
            `${active.length} soru seti seçili`
          )}
          {archived > 0 && ` · ${archived} arşivlenmiş set çekilmez`}
        </Muted>
        {misfits.length > 0 && (
          <Badge status="warning">{misfits.length} set uymuyor</Badge>
        )}
      </div>
    </div>
  );
}

function PickedQuestions({
  ids,
  questions,
}: {
  ids: string[];
  questions: ArchivableQuestion[];
}) {
  const picks = new Set(ids);
  const picked = questions.filter(({ id }) => picks.has(id));
  const active = picked.filter(({ archived }) => !archived);
  const archived = picked.length - active.length;
  return (
    <Muted className="min-w-0 wrap-anywhere">
      {active.length === 1 ? (
        <bdi>{active[0]!.text}</bdi>
      ) : (
        `${active.length} soru seçili`
      )}
      {archived > 0 && ` · ${archived} arşivlenmiş soru çekilmez`}
    </Muted>
  );
}
