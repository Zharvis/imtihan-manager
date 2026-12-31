import { expect, test } from "vitest";
import {
  copyItem,
  hasRoomFor,
  linkLengths,
  misfitsOf,
  newItem,
  openSections,
  pickableQuestions,
  pickableSets,
  resizeLink,
  savedSections,
  type ItemDraft,
  type LinkDraft,
  type SlotDraft,
} from "../../src/client/lib/exam-draft.js";
import type { BankSet } from "../../src/client/lib/places.js";

const points = { minPoints: 1, maxPoints: 5 };
const link = (length: number, setIds: string[] = []): LinkDraft => ({
  id: "link",
  linkedPoints: Array.from({ length }, () => points),
  setIds,
});
const items = (length: number): ItemDraft[] =>
  Array.from({ length }, () => newItem("fixed"));
const bankItem = (id: string, archived = false) => ({
  id,
  text: id,
  placeId: null,
  searchText: id,
  archived,
});
const bankSet = (id: string, length: number, archived = false): BankSet => ({
  ...bankItem(id, archived),
  length,
});

test("an exam opens as a draft and is saved with every kind of slot", () => {
  const range = { minNumber: 1, maxNumber: null };
  const draft = openSections([
    {
      id: "section",
      title: "Kur'an",
      slots: [
        { id: "1", ...points, questions: [{ id: "q1" }, { id: "q2" }] },
        { id: "2", linkedPoints: [points, points], sets: [{ id: "s1" }] },
        { id: "3", ...points, heading: "Tecvid" },
        { id: "4", ...points, numberText: "{sayı}. sayfa", ...range },
      ],
    },
  ]);
  expect(draft[0]!.slots.map(({ id }) => id)).toEqual(["1", "2", "3", "4"]);
  expect(savedSections(draft)).toEqual([
    {
      title: "Kur'an",
      slots: [
        { ...points, questionIds: ["q1", "q2"] },
        { linkedPoints: [points, points], setIds: ["s1"] },
        { ...points, heading: "Tecvid" },
        { ...points, numberText: "{sayı}. sayfa", ...range },
      ],
    },
  ]);
});

test("an empty minimum is saved as 0, an empty maximum stays empty", () => {
  const empty = { minPoints: null, maxPoints: null };
  const saved = { minPoints: 0, maxPoints: null };
  expect(
    savedSections([
      {
        id: "section",
        title: "Bölüm",
        slots: [
          { id: "1", ...empty, questionIds: [] },
          { id: "2", linkedPoints: [empty, points], setIds: [] },
        ],
      },
    ])[0]!.slots,
  ).toEqual([
    { ...saved, questionIds: [] },
    { linkedPoints: [saved, points], setIds: [] },
  ]);
});

test("a copy is an item of its own", () => {
  const item = newItem("question");
  const copy = copyItem(item);
  expect(copy).toEqual({ ...item, id: copy.id });
  expect(copy.id).not.toBe(item.id);
});

test("linked slots count one by one towards the 100 a section holds", () => {
  expect(hasRoomFor(items(97), "set")).toBe(true);
  expect(hasRoomFor(items(98), "set")).toBe(false);
  expect(hasRoomFor(items(99), "question")).toBe(true);
  expect(hasRoomFor(items(100), "question")).toBe(false);
  expect(hasRoomFor([...items(95), link(3)], link(3))).toBe(false);
  expect(hasRoomFor([...items(94), link(3)], link(3))).toBe(true);
});

test("a set can be as long as the section has room for", () => {
  const short = link(2);
  // No set has more than 20 questions.
  expect(linkLengths([short], short)).toHaveLength(19);
  expect(linkLengths([short], short).at(-1)).toBe(20);
  expect(linkLengths([...items(96), short], short)).toEqual([2, 3, 4]);
  expect(linkLengths([...items(98), short], short)).toEqual([2]);
});

test("resizing linked slots keeps the points of those that stay", () => {
  const longer = resizeLink(link(2, ["s1"]), 3);
  const added = { minPoints: 0, maxPoints: null };
  expect(longer).toEqual({
    id: "link",
    linkedPoints: [points, points, added],
    setIds: ["s1"],
  });
  expect(resizeLink(longer, 2).linkedPoints).toEqual([points, points]);
});

test("an archived question can only be taken out", () => {
  const bank = [bankItem("active"), bankItem("picked", true), bankItem("other", true)];
  const slot: SlotDraft = { id: "1", ...points, questionIds: ["picked"] };
  expect(pickableQuestions(bank, slot)).toEqual([
    bankItem("active"),
    { ...bankItem("picked", true), note: "arşivde, çekilmez" },
  ]);
});

test("a set that doesn't fit or is archived can only be taken out", () => {
  const bank = [
    bankSet("fits", 2),
    bankSet("short", 3),
    bankSet("archived", 2, true),
    bankSet("pickedArchived", 2, true),
    bankSet("pickedShort", 3),
    bankSet("pickedBoth", 4, true),
  ];
  const picked = link(2, ["pickedArchived", "pickedShort", "pickedBoth"]);
  expect(pickableSets(bank, picked).map(({ id, note }) => [id, note])).toEqual([
    ["fits", "2 soru"],
    ["pickedArchived", "2 soru · arşivde, çekilmez"],
    ["pickedShort", "3 soru · bu sıralara uymuyor"],
    ["pickedBoth", "4 soru · bu sıralara uymuyor · arşivde, çekilmez"],
  ]);
  expect(misfitsOf(bank, picked).map(({ id }) => id)).toEqual([
    "pickedShort",
    "pickedBoth",
  ]);
});
