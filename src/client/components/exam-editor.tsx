import { parseResponse } from "hono/client";
import { useState } from "react";
import {
  countSlots,
  MAX_SLOTS,
  MINIMUM_PERCENT,
} from "../../shared/schemas/exam.ts";
import type { MinimumRule } from "../../shared/scoring.ts";
import {
  isFixed,
  isLinked,
  isNumberSlot,
  isWrittenInExam,
} from "../../shared/slot-kinds.ts";
import { api, request } from "../lib/api.ts";
import { formatPercent, formatPoints } from "../lib/format.ts";
import {
  itemName,
  type ItemDraft,
  type LinkDraft,
  type SectionDraft,
  type SlotDraft,
} from "../lib/exam-draft.ts";
import {
  ARCHIVED_NOTE,
  examProblemText,
  linkList,
  slotList,
} from "../lib/labels.ts";
import { moveItem } from "../lib/list.ts";
import { useOrgMutation } from "../lib/organization.ts";
import type { ArchivableQuestion, BankSet, Place } from "../lib/places.ts";
import {
  NEW_SLOT_POINTS,
  slotsMaximum,
  withNumbers,
  type SlotPoints,
} from "../lib/slots.ts";
import { notBlank } from "../lib/validation.ts";
import { useEditSession } from "../lib/use-edit-session.ts";
import { ErrorMessage } from "./error-message.tsx";
import { ItemRow } from "./exam-slots.tsx";
import { NumberField, SwitchField, TextField } from "./fields.tsx";
import { Lockable } from "./lockable.tsx";
import {
  AlertDialog,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
} from "./ui/alert-dialog.tsx";
import { Card, CardBand, CardTitle } from "./ui/card.tsx";
import { CheckboxChip, CheckboxGroup } from "./ui/checkbox.tsx";
import { FieldLegend, FieldSet } from "./ui/field.tsx";
import { cn } from "./ui/cn.ts";
import { ChevronDownIcon, PlusIcon } from "./ui/icons.tsx";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "./ui/menu.tsx";
import { Message } from "./ui/status.tsx";
import { Muted, PageHeader } from "./page.tsx";
import { RowMenu } from "./row-menu.tsx";
import { SlotColumns } from "./slot-row.tsx";
import { QuestionPicker, type PickerRow } from "./question-picker.tsx";
import { Button, ButtonGroup } from "./ui/button.tsx";

interface ExamEditorProps {
  exam: {
    id: string;
    title: string;
    classIds: string[];
    sections: SectionDraft[];
  } & MinimumRule;
  classes: { id: string; name: string }[];
  places: Place[];
  // Archived ones too, so that a picked one can still be taken out of its slot.
  questions: ArchivableQuestion[];
  sets: BankSet[];
}

let newRows = 0;
const newId = () => `new-${newRows++}`;

const NEW_LINK_LENGTH = 3;

const savedPoints = ({ minPoints, maxPoints }: SlotPoints) => ({
  minPoints: minPoints ?? 0,
  maxPoints,
});

function savedSlot(item: ItemDraft) {
  if (isLinked(item)) {
    const { linkedPoints, setIds } = item;
    return { linkedPoints: linkedPoints.map(savedPoints), setIds };
  }
  const points = savedPoints(item);
  if (isFixed(item)) return { ...points, heading: item.heading };
  if (isNumberSlot(item)) {
    const { numberText, minNumber, maxNumber } = item;
    return { ...points, numberText, minNumber, maxNumber };
  }
  return { ...points, questionIds: item.questionIds };
}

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
  const [title, setTitle] = useState(exam.title);
  const [classIds, setClassIds] = useState(exam.classIds);
  const [rule, setRule] = useState<MinimumRule>({
    hasMinimums: exam.hasMinimums,
    minimumPercent: exam.minimumPercent,
  });
  const [sections, setSections] = useState<SectionDraft[]>(exam.sections);
  const [confirming, setConfirming] = useState(false);
  const [pickingId, setPickingId] = useState<string | null>(null);
  // Apart from the ID, so the dialog keeps its content while it fades out.
  const [pickerOpen, setPickerOpen] = useState(false);
  const param = { id: exam.id };

  const saveDraft = () =>
    request(
      parseResponse(
        api.exams[":id"].$put({
          param,
          json: {
            title,
            classIds,
            ...rule,
            sections: sections.map((section) => ({
              title: section.title,
              slots: section.slots.map(savedSlot),
            })),
          },
        }),
      ),
    );
  const checkDraft = () =>
    request(parseResponse(api.exams[":id"].check.$get({ param })));
  const { isSaving, error, saved, edited, save } =
    useEditSession<Awaited<ReturnType<typeof checkDraft>>>();
  const create = useOrgMutation(() =>
    request(parseResponse(api.exams[":id"].create.$post({ param }))),
  );

  async function saveAndCheck() {
    const checked = (await save(saveDraft, checkDraft))?.check;
    if (checked?.problems.length !== 0) return;
    setPickerOpen(false);
    setConfirming(true);
  }
  function changeRule(change: Partial<MinimumRule>) {
    edited();
    setRule({ ...rule, ...change });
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
        isWrittenInExam(slot)
          ? []
          : { slot, name: itemName(sectionIndex, first, slot) },
      ),
    )
    .find(({ slot }) => slot.id === pickingId);

  const total = slotsMaximum(sections.flatMap(({ slots }) => slots));
  const isBusy = isSaving || create.isPending;
  const problems = saved?.check?.problems ?? [];
  const warnings = saved?.check?.warnings ?? [];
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
        data-wide
        className="flex flex-col gap-6"
        onSubmit={(event) => {
          event.preventDefault();
          const submitter = (event.nativeEvent as SubmitEvent).submitter;
          create.reset();
          setConfirming(false);
          if (submitter?.dataset.action === "create") {
            void saveAndCheck();
          } else {
            void save(saveDraft);
          }
        }}
      >
        <PageHeader title="Sınav taslağı">
          {/* The summary is far below there. */}
          <Muted className="tabular-nums lg:hidden">
            {formatPoints(total)} puan
          </Muted>
        </PageHeader>
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
          <Lockable
            // Nothing can be saved once it's created.
            isLocked={create.isPending}
            className="flex min-w-0 flex-col gap-6"
          >
            <Card className="flex flex-col gap-4">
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
                <FieldLegend label>Sınıflar</FieldLegend>
                {classes.length === 0 && <Muted>Henüz sınıf yok.</Muted>}
                <CheckboxGroup
                  className="flex flex-row flex-wrap gap-2"
                  value={classIds}
                  onValueChange={(value) => {
                    edited();
                    setClassIds(value);
                  }}
                >
                  {classes.map(({ id, name }) => (
                    <CheckboxChip key={id} value={id}>
                      <bdi>{name}</bdi>
                    </CheckboxChip>
                  ))}
                </CheckboxGroup>
              </FieldSet>
              <div className="flex flex-col gap-3 border-t border-(--ui-border) pt-4">
                <SwitchField
                  label="En düşük puan uygula"
                  checked={rule.hasMinimums}
                  onCheckedChange={(hasMinimums) => changeRule({ hasMinimums })}
                />
                <NumberField
                  label="En düşük puan yüzdesi (isteğe bağlı)"
                  description="Örneğin 50 yazarsanız 10 puanlık bir soruda en düşük puan 5 olur; yarım puana aşağı yuvarlanır. Boş bırakırsanız her sorununkini kendiniz girersiniz."
                  required={false}
                  disabled={!rule.hasMinimums}
                  {...MINIMUM_PERCENT}
                  value={rule.minimumPercent}
                  onValueChange={(minimumPercent) =>
                    changeRule({ minimumPercent })
                  }
                />
              </div>
            </Card>

            {sections.map((section, sectionIndex) => (
              <SectionCard
                key={section.id}
                index={sectionIndex}
                count={sections.length}
                section={section}
                questions={questions}
                sets={sets}
                rule={rule}
                onChange={(change) => updateSection(section.id, change)}
                onPick={openPicker}
                onMove={(to) =>
                  changeSections(moveItem(sections, sectionIndex, to))
                }
                onRemove={() =>
                  changeSections(sections.filter(({ id }) => id !== section.id))
                }
              />
            ))}
            <Button
              variant="quiet"
              className="self-start"
              onClick={() =>
                changeSections([
                  ...sections,
                  {
                    id: newId(),
                    title: `Bölüm ${sections.length + 1}`,
                    slots: [],
                  },
                ])
              }
            >
              <PlusIcon />
              Bölüm ekle
            </Button>
          </Lockable>

          <Card
            aria-label="Özet"
            className="flex flex-col gap-4 lg:sticky lg:top-6 lg:max-h-[calc(100svh-3rem)] lg:overflow-y-auto"
          >
            <p className="flex items-baseline justify-between gap-2">
              Toplam{" "}
              <strong className="text-lg font-semibold tabular-nums">
                {formatPoints(total)} puan
              </strong>
            </p>
            {sections.length > 0 && (
              <ol
                aria-label="Bölümler"
                className="flex flex-col gap-2 border-t border-(--ui-border) pt-4"
              >
                {sections.map(({ id, title, slots }) => (
                  <li key={id} className="flex justify-between gap-3">
                    <bdi className="min-w-0 wrap-anywhere">{title}</bdi>
                    <Muted className="shrink-0 tabular-nums">
                      {sectionSummary(slots)}
                    </Muted>
                  </li>
                ))}
              </ol>
            )}
            {problems.length > 0 && (
              <Message status="danger" role="alert">
                <p>Sınavı oluşturmak için şunları giderin:</p>
                <ul className="mt-1 list-outside list-disc ps-4">
                  {problems.map((problem) => (
                    <li key={JSON.stringify(problem)}>
                      {examProblemText(problem)}
                    </li>
                  ))}
                </ul>
              </Message>
            )}
            <ErrorMessage error={error ?? create.error} />
            <div className="flex flex-wrap items-center gap-2 lg:flex-col lg:items-stretch">
              {/* First, so that Enter in a field saves and doesn't create. */}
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
              {saved && !saved.check && (
                <Muted role="status" className="lg:text-center">
                  Taslak kaydedildi.
                </Muted>
              )}
            </div>
          </Card>
        </div>

        <AlertDialog
          // An edit takes back what would be confirmed.
          open={confirming && saved !== null}
          onOpenChange={setConfirming}
        >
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

const sectionSummary = (slots: ItemDraft[]) =>
  `${countSlots(slots)} soru · ${formatPoints(slotsMaximum(slots))} puan`;

interface SectionCardProps {
  index: number;
  count: number;
  section: SectionDraft;
  questions: ArchivableQuestion[];
  sets: BankSet[];
  rule: MinimumRule;
  onChange: (change: Partial<SectionDraft>) => void;
  /** Opens the bank for the slot with this ID. */
  onPick: (id: string) => void;
  onMove: (to: number) => void;
  onRemove: () => void;
}

function SectionCard({
  index,
  count,
  section,
  questions,
  sets,
  rule,
  onChange,
  onPick,
  onMove,
  onRemove,
}: SectionCardProps) {
  const { slots } = section;
  const name = `${index + 1}. bölüm`;
  const slotCount = countSlots(slots);
  const numbered = withNumbers(slots);
  const setSlots = (next: ItemDraft[]) => onChange({ slots: next });
  const addSlot = (slot: ItemDraft) => setSlots([...slots, slot]);
  return (
    <Card size="flush" aria-label={name}>
      <CardBand>
        <CardTitle className="shrink-0">{name}</CardTitle>
        <div className="min-w-0 grow">
          <TextField
            label={`${name} adı`}
            visibleLabel={null}
            value={section.title}
            onValueChange={(title: string) => onChange({ title })}
            {...notBlank}
          />
        </div>
        <span className="shrink-0 tabular-nums text-(--ui-muted-foreground) max-sm:hidden">
          {sectionSummary(slots)}
        </span>
        <RowMenu
          name={name}
          index={index}
          count={count}
          onMove={onMove}
          onRemove={onRemove}
        />
      </CardBand>
      {slots.length === 0 ? (
        <p className="px-4 pt-4 text-(--ui-muted-foreground)">
          Bu bölümde henüz soru yok.
        </p>
      ) : (
        <>
          <SlotColumns />
          <ol
            aria-label={`${name} soruları`}
            className="divide-y divide-(--ui-border) *:py-3"
          >
            {numbered.map(({ slot }, slotIndex) => (
              <li key={slot.id}>
                <ItemRow
                  section={index}
                  numbered={numbered}
                  index={slotIndex}
                  questions={questions}
                  sets={sets}
                  rule={rule}
                  room={MAX_SLOTS - slotCount}
                  onChange={(next) => setSlots(slots.with(slotIndex, next))}
                  onPick={() => onPick(slot.id)}
                  onMove={(to) => setSlots(moveItem(slots, slotIndex, to))}
                  onDuplicate={() =>
                    setSlots(
                      slots.toSpliced(slotIndex + 1, 0, { ...slot, id: newId() }),
                    )
                  }
                  onRemove={() => setSlots(slots.toSpliced(slotIndex, 1))}
                />
              </li>
            ))}
          </ol>
        </>
      )}
      <div
        className={cn(
          "flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3",
          slots.length > 0 && "border-t border-(--ui-border)",
        )}
      >
        <ButtonGroup aria-label={`${name}: soru ekle`}>
          <Button
            disabled={slotCount >= MAX_SLOTS}
            onClick={() =>
              addSlot({ id: newId(), ...NEW_SLOT_POINTS, questionIds: [] })
            }
          >
            <PlusIcon />
            Soru ekle
            <span className="sr-only"> {name}</span>
          </Button>
          <Menu>
            <MenuTrigger
              aria-label={`Diğer soru türleri ${name}`}
              disabled={slotCount >= MAX_SLOTS}
            >
              <ChevronDownIcon />
            </MenuTrigger>
            <MenuContent align="start">
              <MenuItem
                disabled={slotCount + NEW_LINK_LENGTH > MAX_SLOTS}
                onSelect={() =>
                  addSlot({
                    id: newId(),
                    linkedPoints: Array<SlotPoints>(NEW_LINK_LENGTH).fill(
                      NEW_SLOT_POINTS,
                    ),
                    setIds: [],
                  })
                }
              >
                Soru seti
              </MenuItem>
              <MenuItem
                onSelect={() =>
                  addSlot({ id: newId(), ...NEW_SLOT_POINTS, heading: "" })
                }
              >
                Sabit soru
              </MenuItem>
              <MenuItem
                onSelect={() =>
                  addSlot({
                    id: newId(),
                    ...NEW_SLOT_POINTS,
                    numberText: "",
                    minNumber: null,
                    maxNumber: null,
                  })
                }
              >
                Sayı sorusu
              </MenuItem>
            </MenuContent>
          </Menu>
        </ButtonGroup>
        {/* Why the lowest points above can't be typed in. */}
        {slots.length > 0 &&
          (!rule.hasMinimums ? (
            <Muted>En düşük puan kapalı</Muted>
          ) : (
            rule.minimumPercent !== null && (
              <Muted>
                En düşük puan: {formatPercent(rule.minimumPercent)}
              </Muted>
            )
          ))}
      </div>
    </Card>
  );
}
