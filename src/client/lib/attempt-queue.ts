import { notifyManager, type QueryClient } from "@tanstack/react-query";
import type { ScoreInput } from "../../shared/schemas/attempt.ts";
import { applyScore } from "../../shared/scoring.ts";
import {
  clearDraws,
  closeDraws,
  findReplacement,
  isStillAsked,
  keepChanges,
  openDraws,
  updateDraw,
  type ReplacedPart,
  type Replacement,
} from "./attempt-draws.ts";
import type { AttemptDetail, AttemptDraw } from "./queries.ts";

/** What the queue needs from the server, for one attempt. */
export interface AttemptServer {
  load: () => Promise<AttemptDetail>;
  draw: (slotId: string) => Promise<unknown>;
  /** Stale when the draw was replaced or closed, so saving again can't work. */
  score: (draw: AttemptDraw, input: ScoreInput) => Promise<"saved" | "stale">;
  /** Gives what changed in the draw. */
  replaceNumber: (
    drawId: string,
  ) => Promise<Pick<AttemptDraw, "id"> & Partial<AttemptDraw>>;
  reroll: (drawId: string) => Promise<unknown>;
  finish: () => Promise<unknown>;
  cancel: () => Promise<unknown>;
}

interface Options {
  queryClient: QueryClient;
  /** Where the query keeps the attempt that's shown. */
  queryKey: readonly unknown[];
  /** Everything a saved change can affect, the attempt included. */
  refreshKey: readonly unknown[];
  attemptId: string;
  userId: string;
  server: AttemptServer;
}

type Action = "draw" | "score" | "retry" | "replace" | "finish" | "cancel";

interface Run {
  isPending: boolean;
  error: Error | null;
}

interface State {
  /** The last run of each action. */
  runs: Partial<Record<Action, Run>>;
  /** What the last draw was for. */
  drawnSlotId: string | null;
  /** What the last replacement was for. */
  replacement: Replacement | null;
  /** The IDs of draws with a change the server doesn't have. */
  unsaved: ReadonlySet<string>;
  /**
   * Whether a change was dropped because its question was replaced elsewhere,
   * like in another tab or by a request whose response got lost.
   */
  hasLostChange: boolean;
}

/** Shows each change to an attempt at once, and saves them one after another. */
export function createAttemptQueue({
  queryClient,
  queryKey,
  refreshKey,
  attemptId,
  userId,
  server,
}: Options) {
  const mutationKey = ["attempt", attemptId];
  const scope = { id: `attempt-${attemptId}` };

  let state: State = {
    runs: {},
    drawnSlotId: null,
    replacement: null,
    unsaved: new Set(),
    hasLostChange: false,
  };
  // Once cancelled, unsaved changes still show, but nothing waits for them.
  let isCancelled = false;
  const hasUnsaved = () => !isCancelled && state.unsaved.size > 0;
  const listeners = new Set<() => void>();
  function update(changes: Partial<State>) {
    state = { ...state, ...changes };
    for (const listener of listeners) listener();
  }

  const getShown = () => queryClient.getQueryData<AttemptDetail>(queryKey);
  const changeShown = (change: (attempt: AttemptDetail) => AttemptDetail) =>
    queryClient.setQueryData<AttemptDetail>(
      queryKey,
      (attempt) => attempt && change(attempt),
    );
  /** Whether the screen still asks what this draw did, and takes a score for it. */
  function isShown(draw: AttemptDraw) {
    const attempt = getShown();
    return attempt !== undefined && isStillAsked(attempt, draw);
  }

  function markUnsaved(draws: AttemptDraw[], isUnsaved: boolean) {
    const unsaved = new Set(state.unsaved);
    for (const { id } of draws) {
      if (isUnsaved) unsaved.add(id);
      else unsaved.delete(id);
    }
    update({ unsaved });
  }
  function loseChanges(draws: AttemptDraw[]) {
    markUnsaved(draws, false);
    update({ hasLostChange: true });
  }

  async function refresh() {
    // With more changes on the way, the last one does this.
    const isLast = () => queryClient.isMutating({ mutationKey }) === 1;
    if (!isLast()) return;
    if (!hasUnsaved()) {
      await queryClient.invalidateQueries({ queryKey: refreshKey });
      return;
    }
    const loaded = await server.load().catch(() => null);
    const shown = getShown();
    if (
      !loaded ||
      !shown ||
      !isLast() ||
      // Showing it would leave this page, and the unsaved changes with it.
      loaded.status !== "in_progress" ||
      loaded.examinerId !== userId
    ) {
      return;
    }
    const changed = openDraws(shown).filter(({ id }) => state.unsaved.has(id));
    const lost = changed.filter((draw) => !isStillAsked(loaded, draw));
    if (lost.length > 0) loseChanges(lost);
    queryClient.setQueryData<AttemptDetail>(
      queryKey,
      keepChanges(loaded, changed),
    );
  }

  /** Waits for its turn. Gives whether it worked, after refreshing. */
  async function run<T>(
    action: Action,
    save: () => Promise<T>,
    callbacks: {
      onMutate?: () => Promise<void>;
      onSuccess?: (saved: T) => void;
      onError?: () => void;
      onRefreshed?: () => void;
    } = {},
  ) {
    const started: Run = { isPending: true, error: null };
    update({ runs: { ...state.runs, [action]: started } });
    function end(error: Error | null) {
      // A later run of the same action has taken its place.
      if (state.runs[action] !== started) return;
      update({ runs: { ...state.runs, [action]: { isPending: false, error } } });
    }
    try {
      await queryClient
        .getMutationCache()
        .build(queryClient, {
          mutationKey,
          scope,
          mutationFn: save,
          onMutate: callbacks.onMutate,
          onSuccess: callbacks.onSuccess,
          onError: callbacks.onError,
          onSettled: async () => {
            await refresh();
            callbacks.onRefreshed?.();
          },
        })
        .execute(undefined);
      end(null);
      return true;
    } catch (error) {
      end(error as Error);
      return false;
    }
  }

  async function saveScore(draw: AttemptDraw, input: ScoreInput) {
    if ((await server.score(draw, input)) === "saved") return;
    loseChanges([draw]);
    changeShown((attempt) => closeDraws(attempt, [draw]));
  }

  /**
   * Takes the draw as it was scored, because a note is saved with a delay and
   * the slot can hold another question by then.
   */
  const score = (draw: AttemptDraw, input: ScoreInput) =>
    run(
      "score",
      async () => {
        if (isShown(draw)) await saveScore(draw, input);
      },
      {
        onMutate: async () => {
          if (!isShown(draw)) return;
          update({ hasLostChange: false });
          changeShown((attempt) =>
            // An invalid score is null and changes nothing here. The server refuses it.
            updateDraw(attempt, draw.id, (current) => ({
              ...current,
              ...applyScore(current, input),
            })),
          );
          await queryClient.cancelQueries({ queryKey });
        },
        onError: () => markUnsaved([draw], true),
      },
    );

  const retry = () =>
    run("retry", async () => {
      const attempt = getShown();
      for (const draw of attempt ? openDraws(attempt) : []) {
        if (!state.unsaved.has(draw.id)) continue;
        await saveScore(
          draw,
          draw.criteria.length > 0
            ? { marks: draw.marks, note: draw.note }
            : { points: draw.points, note: draw.note },
        );
        markUnsaved([draw], false);
      }
      update({ runs: { ...state.runs, score: undefined } });
    });

  // Slots being drawn for, so that coming back to one doesn't ask twice.
  const drawing = new Set<string>();
  async function drawSlot(slotId: string) {
    if (drawing.has(slotId)) return false;
    drawing.add(slotId);
    update({ drawnSlotId: slotId });
    return run("draw", () => server.draw(slotId), {
      onRefreshed: () => drawing.delete(slotId),
    });
  }

  /**
   * Replaces the number, or the question with its whole set. Does nothing if
   * the draw was replaced just before, so its successor isn't used up.
   */
  async function replace(part: ReplacedPart, draw: AttemptDraw) {
    const attempt = getShown();
    if (!attempt || !isShown(draw)) return false;
    const replacement = findReplacement(attempt, draw, part);
    const { replaced, fixed } = replacement;
    const first = replaced[0]!;
    update({ replacement });
    return run(
      "replace",
      /** Gives what changes on screen until the attempt is loaded again. */
      async () => {
        if (part === "number") {
          const saved = await server.replaceNumber(first.id);
          return (shown: AttemptDetail) =>
            updateDraw(shown, saved.id, (current) => ({ ...current, ...saved }));
        }
        await server.reroll(first.id);
        return (shown: AttemptDetail) => closeDraws(shown, replaced);
      },
      {
        onSuccess: (change) => {
          markUnsaved([...replaced, ...fixed], false);
          changeShown((shown) => change(clearDraws(shown, fixed)));
        },
      },
    );
  }

  const finish = () =>
    run("finish", async () => {
      if (hasUnsaved()) {
        throw new Error("Önce kaydedilemeyen değişiklikleri kaydedin.");
      }
      return server.finish();
    });

  const cancel = () =>
    run("cancel", server.cancel, {
      onSuccess: () => {
        isCancelled = true;
      },
    });

  /** What's going on in a slot. Its draw is null when it has none that's open. */
  function statusOf(slotId: string, draw: AttemptDraw | null) {
    const { runs, replacement, drawnSlotId } = state;
    const isIn = (draws: AttemptDraw[] = []) =>
      draws.some(({ id }) => id === draw?.id);
    const error = draw
      ? isIn(replacement?.replaced) && runs.replace?.error
      : drawnSlotId === slotId && runs.draw?.error;
    return {
      isBeingReplaced:
        runs.replace?.isPending === true &&
        (isIn(replacement?.replaced) || isIn(replacement?.fixed)),
      error: error || null,
    };
  }

  return {
    mutationKey,
    getState: () => state,
    /**
     * Tells the listener after the query's own, or the page would briefly see
     * that a change is saved without the attempt that came with it.
     */
    subscribe(onChange: () => void) {
      const listener = notifyManager.batchCalls(onChange);
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    /** Whether leaving now would lose a change. */
    hasUnsaved,
    isSaving: () => queryClient.isMutating({ mutationKey }) > 0,
    statusOf,
    score,
    retry,
    drawSlot,
    replace,
    finish,
    cancel,
  };
}
