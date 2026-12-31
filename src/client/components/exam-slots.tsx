import type { ReactNode } from "react";
import { findOwner } from "../../shared/fixed-slots.ts";
import {
  NUMBER_LIMITS,
  NUMBER_PLACEHOLDER,
} from "../../shared/number-question.ts";
import { SLOT_TEXT_LENGTH } from "../../shared/schemas/exam.ts";
import { SET_LENGTH } from "../../shared/schemas/question-set.ts";
import type { MinimumRule } from "../../shared/scoring.ts";
import { isFixed, isLinked, isNumberSlot } from "../../shared/slot-kinds.ts";
import {
  itemName,
  slotName,
  type ItemDraft,
  type LinkDraft,
  type NumberDraft,
} from "../lib/exam-draft.ts";
import { slotRange } from "../lib/labels.ts";
import type { ArchivableQuestion, BankSet } from "../lib/places.ts";
import { NEW_SLOT_POINTS } from "../lib/slots.ts";
import { NumberField, SelectField, TextField } from "./fields.tsx";
import { Muted } from "./page.tsx";
import { RowMenu } from "./row-menu.tsx";
import { SlotPointsFields } from "./slot-points.tsx";
import { SlotNumber, SlotRow } from "./slot-row.tsx";
import { Button } from "./ui/button.tsx";
import { Badge } from "./ui/status.tsx";

/** What a fixed slot belongs to, which follows from the order. */
function ownerText(numbered: { slot: ItemDraft; first: number }[], index: number) {
  const owner = findOwner(numbered, index, ({ slot }) => isFixed(slot));
  if (!owner) return "Başka soruya bağlı değil.";
  return isLinked(owner.slot)
    ? `${slotRange(owner.first, owner.slot.linkedPoints.length)} sorulardaki sete bağlı.`
    : `${owner.first}. soruya bağlı.`;
}

interface ItemRowProps {
  section: number;
  /** Every item of the section, with the number of its first question. */
  numbered: { slot: ItemDraft; first: number }[];
  index: number;
  questions: ArchivableQuestion[];
  sets: BankSet[];
  rule: MinimumRule;
  /** How many more questions the section can hold. */
  room: number;
  onChange: (item: ItemDraft) => void;
  onPick: () => void;
  onMove: (to: number) => void;
  onDuplicate: () => void;
  onRemove: () => void;
}

/** A question of the draft: drawn from a list, written here, or several from one set. */
export function ItemRow({
  section,
  numbered,
  index,
  questions,
  sets,
  rule,
  room,
  onChange,
  onPick,
  onMove,
  onDuplicate,
  onRemove,
}: ItemRowProps) {
  const { slot, first } = numbered[index]!;
  const name = itemName(section, first, slot);
  const length = isLinked(slot) ? slot.linkedPoints.length : 1;
  const menu = (
    <RowMenu
      name={name}
      index={index}
      count={numbered.length}
      duplicateDisabled={length > room}
      onMove={onMove}
      onDuplicate={onDuplicate}
      onRemove={onRemove}
    />
  );

  if (isLinked(slot)) {
    return (
      <LinkRows
        name={name}
        section={section}
        first={first}
        link={slot}
        sets={sets}
        rule={rule}
        maxLength={room + length}
        menu={menu}
        onChange={(change) => onChange({ ...slot, ...change })}
        onPick={onPick}
      />
    );
  }
  const points = (
    <SlotPointsFields
      name={name}
      rule={rule}
      value={slot}
      onChange={(change) => onChange({ ...slot, ...change })}
    />
  );
  if (isFixed(slot)) {
    return (
      <SlotRow
        group={`${name}: sabit soru`}
        number={<SlotNumber first={first} />}
        points={points}
        menu={menu}
      >
        <TextField
          label={`${name} başlığı`}
          visibleLabel={null}
          placeholder="Başlık yazın"
          description={`Sabit soru: her öğrenciye aynısı sorulur. ${ownerText(numbered, index)}`}
          maxLength={SLOT_TEXT_LENGTH}
          value={slot.heading}
          onValueChange={(heading: string) => onChange({ ...slot, heading })}
        />
      </SlotRow>
    );
  }
  if (isNumberSlot(slot)) {
    return (
      <SlotRow
        group={`${name}: sayı sorusu`}
        number={<SlotNumber first={first} />}
        points={points}
        menu={menu}
      >
        <NumberSlotFields name={name} slot={slot} onChange={onChange} />
      </SlotRow>
    );
  }
  return (
    <SlotRow number={<SlotNumber first={first} />} points={points} menu={menu}>
      <Picked
        kind="question"
        name={name}
        ids={slot.questionIds}
        rows={questions}
        onPick={onPick}
      />
    </SlotRow>
  );
}

function NumberSlotFields({
  name,
  slot,
  onChange,
}: {
  name: string;
  slot: NumberDraft;
  onChange: (slot: NumberDraft) => void;
}) {
  const range = { ...NUMBER_LIMITS, step: 1, compact: true, required: false };
  return (
    <div className="flex flex-col gap-2">
      <TextField
        label={`${name} metni`}
        visibleLabel={null}
        placeholder={`${NUMBER_PLACEHOLDER}. sayfayı okuyun`}
        description={`Sayı sorusu: ${NUMBER_PLACEHOLDER} yazan yerde, her öğrenciye aşağıdaki aralıktan rastgele çekilen bir sayı çıkar.`}
        insert={{
          label: (
            <>
              Metne sayı ekle<span className="sr-only"> {name}</span>
            </>
          ),
          text: NUMBER_PLACEHOLDER,
        }}
        maxLength={SLOT_TEXT_LENGTH}
        value={slot.numberText}
        onValueChange={(numberText: string) =>
          onChange({ ...slot, numberText })
        }
      />
      <div className="flex gap-3">
        <div className="w-28">
          <NumberField
            {...range}
            label={`${name}, en küçük sayı`}
            visibleLabel="En küçük sayı"
            value={slot.minNumber}
            onValueChange={(minNumber) => onChange({ ...slot, minNumber })}
          />
        </div>
        <div className="w-28">
          <NumberField
            {...range}
            label={`${name}, en büyük sayı`}
            visibleLabel="En büyük sayı"
            value={slot.maxNumber}
            onValueChange={(maxNumber) => onChange({ ...slot, maxNumber })}
          />
        </div>
      </div>
    </div>
  );
}

function LinkRows({
  name,
  section,
  first,
  link,
  sets,
  rule,
  maxLength,
  menu,
  onChange,
  onPick,
}: {
  name: string;
  section: number;
  /** The number of the first of its questions in the section. */
  first: number;
  link: LinkDraft;
  sets: BankSet[];
  rule: MinimumRule;
  /** As many as the section still has room for. */
  maxLength: number;
  menu: ReactNode;
  onChange: (change: Partial<LinkDraft>) => void;
  onPick: () => void;
}) {
  const { linkedPoints } = link;
  const picks = new Set(link.setIds);
  const misfits = sets.filter(
    ({ id, length }) => picks.has(id) && length !== linkedPoints.length,
  );
  const lengths = Math.min(SET_LENGTH.max, maxLength) - SET_LENGTH.min + 1;
  return (
    <div
      role="group"
      aria-label={`${name}: soru seti`}
      className="flex flex-col gap-2"
    >
      <SlotRow
        number={<SlotNumber first={first} length={linkedPoints.length} />}
        menu={menu}
      >
        <Picked
          kind="set"
          name={name}
          ids={link.setIds}
          rows={sets}
          onPick={onPick}
        >
          {misfits.length > 0 && (
            <Badge status="warning">{misfits.length} set uymuyor</Badge>
          )}
        </Picked>
      </SlotRow>
      <SlotRow>
        <div className="flex items-center gap-2">
          <span aria-hidden="true" className="text-(--ui-muted-foreground)">
            Setteki soru sayısı
          </span>
          <SelectField
            label={`${name}: setteki soru sayısı`}
            visibleLabel={null}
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
      </SlotRow>
      {linkedPoints.map((points, index) => (
        <SlotRow
          // The points belong to the position, not to a question.
          key={index}
          points={
            <SlotPointsFields
              name={slotName(section, first + index)}
              rule={rule}
              value={points}
              onChange={(value) =>
                onChange({ linkedPoints: linkedPoints.with(index, value) })
              }
            />
          }
        >
          <Muted>{first + index}. soru</Muted>
        </SlotRow>
      ))}
    </div>
  );
}

const PICK_TEXTS = {
  question: {
    button: "Soru seç",
    none: "Soru seçilmedi",
    noneActive: "Etkin soru yok",
    picked: "soru seçili",
    archived: "arşivlenmiş soru çekilmez",
  },
  set: {
    button: "Soru seti seç",
    none: "Soru seti seçilmedi",
    noneActive: "Etkin soru seti yok",
    picked: "soru seti seçili",
    archived: "arşivlenmiş set çekilmez",
  },
};

/** What was picked from the bank for a row, and the button that changes it. */
function Picked({
  kind,
  name,
  ids,
  rows,
  onPick,
  children,
}: {
  kind: keyof typeof PICK_TEXTS;
  name: string;
  ids: string[];
  rows: { id: string; text: string; archived: boolean }[];
  onPick: () => void;
  children?: ReactNode;
}) {
  const texts = PICK_TEXTS[kind];
  const picks = new Set(ids);
  const picked = rows.filter(({ id }) => picks.has(id));
  const active = picked.filter(({ archived }) => !archived);
  const archived = picked.length - active.length;
  return (
    <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
      <span className="min-w-0 flex-1 basis-40 self-center wrap-anywhere">
        {active.length === 0 ? (
          <Badge status="warning">
            {archived > 0 ? texts.noneActive : texts.none}
          </Badge>
        ) : active.length === 1 ? (
          <bdi>{active[0]!.text}</bdi>
        ) : (
          `${active.length} ${texts.picked}`
        )}
        {archived > 0 && (
          <Muted>{` · ${archived} ${texts.archived}`}</Muted>
        )}
      </span>
      {children}
      <Button onClick={onPick}>
        {texts.button}
        <span className="sr-only"> {name}</span>
      </Button>
    </div>
  );
}
