import { notifyManager, QueryClient, QueryObserver } from "@tanstack/react-query";
import { expect, test } from "vitest";
import {
  createAttemptQueue,
  type AttemptServer,
} from "../../src/client/lib/attempt-queue.js";
import type { AttemptDetail, AttemptDraw } from "../../src/client/lib/queries.js";

const EXAMINER = "examiner";

/** Slot 1 with its fixed slot 2, slot 3, and a set in 4 and 5 with its fixed slot 6. */
const SLOTS = [
  { id: "1", linkId: null, heading: null },
  { id: "2", linkId: null, heading: "Tecvid" },
  { id: "3", linkId: null, heading: null },
  { id: "4", linkId: "set", heading: null },
  { id: "5", linkId: "set", heading: null },
  { id: "6", linkId: null, heading: "Mahreç" },
];

/** A server in memory. `next` changes how it answers the next requests. */
function createServer() {
  const draws = new Map<string, AttemptDraw>();
  const requests: string[] = [];
  const answers: (() => Promise<void>)[] = [];
  let status = "in_progress";
  let drawn = 0;

  const drawFor = (slotId: string) => {
    const draw = {
      id: `draw${++drawn}`,
      status: "open",
      revision: 0,
      number: slotId === "1" ? 1 : null,
      criteria: [],
      marks: {},
      points: null,
      note: "",
      minPoints: 0,
      maxPoints: 5,
    } as Partial<AttemptDraw> as AttemptDraw;
    draws.set(slotId, draw);
    return draw;
  };
  for (const { id } of SLOTS) drawFor(id);

  const slotOf = (drawId: string) =>
    [...draws].find(([, draw]) => draw.id === drawId)?.[0];
  const change = (slotId: string, changes: Partial<AttemptDraw>) => {
    const draw = draws.get(slotId)!;
    draws.set(slotId, { ...draw, revision: draw.revision + 1, ...changes });
  };
  const cleared = { points: null, note: "" };
  async function answer(request: string) {
    requests.push(request);
    await answers.shift()?.();
  }

  const server: AttemptServer = {
    async load() {
      await answer("load");
      return {
        status,
        examinerId: EXAMINER,
        sections: [
          {
            title: "Bölüm",
            slots: SLOTS.map((slot) => ({
              ...slot,
              draw: draws.get(slot.id) ?? null,
            })),
          },
        ],
      } as unknown as AttemptDetail;
    },
    async draw(slotId) {
      await answer(`draw ${slotId}`);
      if (!draws.has(slotId)) drawFor(slotId);
    },
    async score({ id, revision }, input) {
      const slotId = slotOf(id);
      await answer(`score ${slotId ?? "gone"} ${JSON.stringify(input)}`);
      const draw = slotId && draws.get(slotId);
      if (!draw || draw.revision !== revision) return "stale";
      draws.set(slotId, { ...draw, ...input } as AttemptDraw);
      return "saved";
    },
    async replaceNumber(drawId) {
      const slotId = slotOf(drawId)!;
      await answer(`number ${slotId}`);
      change(slotId, { ...cleared, number: 2 });
      change("2", cleared);
      const { id, number, points, note, revision } = draws.get(slotId)!;
      return { id, number, points, note, revision };
    },
    async reroll(drawId) {
      const slotId = slotOf(drawId)!;
      await answer(`reroll ${slotId}`);
      for (const id of slotId === "4" ? ["4", "5"] : [slotId]) drawFor(id);
      if (slotId === "1") change("2", cleared);
      if (slotId === "4") change("6", cleared);
    },
    async finish() {
      await answer("finish");
      status = "finished";
    },
    async cancel() {
      await answer("cancel");
      status = "cancelled";
    },
  };
  return {
    server,
    draws,
    /** What was asked for, without loading. */
    changes: () => requests.filter((request) => request !== "load"),
    fail: (times = 1) => {
      for (let time = 0; time < times; time++) {
        answers.push(() => Promise.reject(new Error("Offline")));
      }
    },
    /** Lets one request through as usual. */
    pass: () => answers.push(async () => {}),
    /** Keeps the next request waiting until the returned function is called. */
    hold: () => {
      let release = () => {};
      const held = new Promise<void>((resolve) => (release = resolve));
      answers.push(() => held);
      return release;
    },
  };
}

async function open() {
  const fake = createServer();
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  const queryKey = ["org", "attempts", "a"];
  // Like the page, which loads the attempt again when it's refreshed.
  const query = { queryKey, queryFn: fake.server.load };
  await queryClient.fetchQuery(query);
  let rendered: AttemptDetail | undefined;
  const observer = new QueryObserver(queryClient, query);
  // `useQuery` hears of changes this way.
  observer.subscribe(
    notifyManager.batchCalls(({ data }) => {
      rendered = data;
    }),
  );
  const queue = createAttemptQueue({
    queryClient,
    queryKey,
    refreshKey: ["org"],
    attemptId: "a",
    userId: EXAMINER,
    server: fake.server,
  });
  const shown = (slotId: string) =>
    queryClient
      .getQueryData<AttemptDetail>(queryKey)!
      .sections[0]!.slots.find(({ id }) => id === slotId)!.draw!;
  return {
    ...fake,
    queue,
    shown,
    /** The draw that the page was last told about, not what the cache holds. */
    rendered: (slotId: string) =>
      rendered?.sections[0]!.slots.find(({ id }) => id === slotId)?.draw,
    unsaved: () => queue.getState().unsaved.size,
    errorOf: (slotId: string) =>
      queue.statusOf(slotId, shown(slotId)).error?.message,
  };
}

/** Until everything that's waiting has reached the server. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 10));

test("shows scores at once, and saves them one after another", async () => {
  const { queue, shown, changes, hold, draws } = await open();
  const release = hold();
  const first = queue.score(shown("1"), { points: 2 });
  const second = queue.score(shown("3"), { points: 3 });
  await settle();
  expect([shown("1").points, shown("3").points]).toEqual([2, 3]);
  expect(changes()).toEqual(['score 1 {"points":2}']);
  expect(queue.isSaving()).toBe(true);

  release();
  expect(await Promise.all([first, second])).toEqual([true, true]);
  expect(changes()).toHaveLength(2);
  expect(draws.get("3")!.points).toBe(3);
  expect(queue.isSaving()).toBe(false);
});

test("a change that failed stays, blocks finishing, and can be saved again", async () => {
  const { queue, shown, changes, fail, draws, unsaved } = await open();
  fail();
  expect(await queue.score(shown("3"), { points: 1 })).toBe(false);
  expect(unsaved()).toBe(1);
  expect(queue.getState().runs.score?.error?.message).toBe("Offline");
  expect(await queue.finish()).toBe(false);
  expect(changes()).not.toContain("finish");

  // Saving another one loads the attempt, which mustn't undo it.
  await queue.score(shown("1"), { points: 2 });
  expect(shown("3").points).toBe(1);
  expect(draws.get("3")!.points).toBeNull();

  expect(await queue.retry()).toBe(true);
  expect(changes().at(-1)).toBe('score 3 {"points":1,"note":""}');
  expect(unsaved()).toBe(0);
  expect(queue.getState().runs.score).toBeUndefined();
  expect(await queue.finish()).toBe(true);
});

test("saving again stops at the first failure and keeps the rest", async () => {
  const { queue, shown, fail, pass, unsaved } = await open();
  fail(2);
  await Promise.all([
    queue.score(shown("1"), { points: 1 }),
    queue.score(shown("3"), { points: 3 }),
  ]);
  expect(unsaved()).toBe(2);
  // The first one is saved, the second one isn't.
  pass();
  fail();
  expect(await queue.retry()).toBe(false);
  expect([...queue.getState().unsaved]).toEqual([shown("3").id]);
  expect(queue.getState().runs.retry?.error?.message).toBe("Offline");
});

test("a replacement clears its fixed slots, and drops scores queued behind it", async () => {
  const { queue, shown, changes, hold } = await open();
  await queue.score(shown("2"), { points: 4 });
  await queue.score(shown("3"), { points: 3 });
  const old = shown("1");
  const release = hold();
  const replaced = queue.replace("question", shown("1"));
  const queued = queue.score(old, { points: 5 });
  await settle();
  for (const [slotId, isBeingReplaced] of [
    ["1", true],
    ["2", true],
    ["3", false],
  ] as const) {
    expect(queue.statusOf(slotId, shown(slotId)).isBeingReplaced).toBe(
      isBeingReplaced,
    );
  }

  release();
  expect(await replaced).toBe(true);
  await queued;
  expect(changes().at(-1)).toBe("reroll 1");
  expect(shown("1").id).not.toBe(old.id);
  expect(shown("1").points).toBeNull();
  expect(shown("2").points).toBeNull();
  expect(shown("3").points).toBe(3);

  // A note that was still being typed belongs to the old question.
  await queue.score(old, { note: "late" });
  expect(shown("1").note).toBe("");
  expect(changes().at(-1)).toBe("reroll 1");
});

test("a set is replaced as a whole, from any of its questions", async () => {
  const { queue, shown, changes } = await open();
  await queue.score(shown("4"), { points: 1 });
  await queue.score(shown("6"), { points: 2 });
  const ids = ["4", "5"].map((slotId) => shown(slotId).id);
  await queue.replace("question", shown("5"));
  expect(changes().at(-1)).toBe("reroll 4");
  for (const slotId of ["4", "5"]) {
    expect(ids).not.toContain(shown(slotId).id);
  }
  expect([shown("4").points, shown("6").points]).toEqual([null, null]);
});

test("a new number keeps the question, and shows while another change is unsaved", async () => {
  const { queue, shown, fail, unsaved } = await open();
  await queue.score(shown("1"), { points: 5 });
  await queue.score(shown("2"), { points: 4 });
  fail();
  await queue.score(shown("3"), { note: "keep" });
  const { id } = shown("1");
  expect(await queue.replace("number", shown("1"))).toBe(true);
  expect(shown("1")).toMatchObject({ id, number: 2, points: null });
  expect(shown("2").points).toBeNull();
  expect(shown("3").note).toBe("keep");
  expect(unsaved()).toBe(1);
});

test("a failed replacement changes nothing, and shows where it was asked for", async () => {
  const { queue, shown, fail, errorOf } = await open();
  await queue.score(shown("2"), { points: 4 });
  const { id } = shown("1");
  fail();
  expect(await queue.replace("question", shown("1"))).toBe(false);
  expect(shown("1").id).toBe(id);
  expect(shown("2").points).toBe(4);
  expect(errorOf("1")).toBe("Offline");
  expect(errorOf("3")).toBeUndefined();
});

test("a replaced question takes no scores while the new one can't be loaded", async () => {
  const { queue, shown, pass, fail, changes } = await open();
  await queue.score(shown("2"), { points: 4 });
  const old = shown("1");
  pass();
  fail();
  expect(await queue.replace("question", shown("1"))).toBe(true);
  expect(shown("2").points).toBeNull();
  expect(shown("1")).toMatchObject({ id: old.id, status: "rerolled" });
  await queue.score(shown("1"), { points: 1 });
  expect(changes().at(-1)).toBe("reroll 1");
  // Scoring loaded the attempt again.
  expect(shown("1").id).not.toBe(old.id);
});

test("a score for a question replaced in another tab is lost, and says so", async () => {
  const { queue, shown, server, unsaved } = await open();
  await server.replaceNumber(shown("1").id);
  expect(await queue.score(shown("1"), { points: 5 })).toBe(true);
  expect(queue.getState().hasLostChange).toBe(true);
  expect(unsaved()).toBe(0);
  expect(shown("1")).toMatchObject({ number: 2, points: null });
  await queue.score(shown("1"), { points: 1 });
  expect(queue.getState().hasLostChange).toBe(false);
  expect(shown("1").points).toBe(1);
});

test("a stale question takes no scores while the new one can't be loaded", async () => {
  const { queue, shown, server, pass, fail } = await open();
  await server.reroll(shown("1").id);
  pass();
  fail();
  await queue.score(shown("1"), { points: 5 });
  expect(shown("1")).toMatchObject({ status: "rerolled", points: null });
});

test("replacing a question gives up what's unsaved in it and its fixed slots", async () => {
  const { queue, shown, fail, unsaved } = await open();
  fail(2);
  await Promise.all([
    queue.score(shown("1"), { points: 1 }),
    queue.score(shown("2"), { points: 2 }),
  ]);
  expect(unsaved()).toBe(2);
  await queue.replace("question", shown("1"));
  expect(unsaved()).toBe(0);
  expect(queue.getState().hasLostChange).toBe(false);
});

test("an unsaved change is lost when a reload shows another question", async () => {
  const { queue, shown, server, fail, unsaved } = await open();
  fail();
  await queue.score(shown("1"), { points: 5 });
  await server.reroll(shown("1").id);
  await queue.score(shown("3"), { points: 3 });
  expect(unsaved()).toBe(0);
  expect(queue.getState().hasLostChange).toBe(true);
  expect(shown("1").points).toBeNull();
  expect(shown("3").points).toBe(3);
});

test("asks once for a slot that's opened twice, and again after a failure", async () => {
  const { queue, draws, changes, fail, hold } = await open();
  draws.delete("3");
  const release = hold();
  const asked = [queue.drawSlot("3"), queue.drawSlot("3")];
  await settle();
  release();
  expect(await Promise.all(asked)).toEqual([true, false]);
  expect(changes()).toEqual(["draw 3"]);

  fail();
  expect(await queue.drawSlot("3")).toBe(false);
  expect(queue.statusOf("3", null).error?.message).toBe("Offline");
  expect(queue.statusOf("1", null).error).toBeNull();
  expect(await queue.drawSlot("3")).toBe(true);
  expect(queue.statusOf("3", null).error).toBeNull();
});

test("the page hears that a question is drawn together with the question", async () => {
  const { queue, draws, shown, rendered, hold } = await open();
  draws.delete("3");
  await queue.replace("question", shown("1"));
  await settle();
  expect(rendered("3")).toBeNull();
  const seen: unknown[] = [];
  queue.subscribe(() => {
    const { draw } = queue.getState().runs;
    if (draw) seen.push([draw.isPending, rendered("3")?.status]);
  });
  const release = hold();
  const drawn = queue.drawSlot("3");
  await settle();
  release();
  await drawn;
  await settle();
  expect(seen[0]).toEqual([true, undefined]);
  expect(seen).not.toContainEqual([false, undefined]);
  expect(seen.at(-1)).toEqual([false, "open"]);
});

test("a click meant for a question that was just replaced spares the new one", async () => {
  const { queue, shown, changes } = await open();
  const old = shown("1");
  await queue.replace("question", old);
  expect(await queue.replace("question", old)).toBe(false);
  expect(queue.getState().runs.replace?.error).toBeNull();
  expect(changes()).toEqual(["reroll 1"]);
});

test("after cancelling, unsaved changes no longer hold anyone back", async () => {
  const { queue, shown, fail } = await open();
  fail();
  await queue.score(shown("3"), { points: 1 });
  expect(queue.hasUnsaved()).toBe(true);
  expect(await queue.cancel()).toBe(true);
  expect(queue.hasUnsaved()).toBe(false);
});
