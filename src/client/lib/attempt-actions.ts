import {
  useIsMutating,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { useBlocker } from "@tanstack/react-router";
import { parseResponse } from "hono/client";
import { useRef, useState } from "react";
import type { ScoreInput } from "../../shared/schemas/attempt.ts";
import { api, errorCode, request } from "./api.ts";
import {
  applyScore,
  clearDraws,
  closeDraws,
  isStillAsked,
  keepChanges,
  openDraws,
  updateDraw,
} from "./attempt-draws.ts";
import { useOrganization } from "./organization.ts";
import {
  attemptKey,
  getAttempt,
  orgKey,
  type AttemptDetail,
  type AttemptDraw,
} from "./queries.ts";

interface Replacement {
  /** Only a question's number, or the whole question or set. */
  part: "number" | "question";
  /** The question, or every question of a set. */
  replaced: AttemptDraw[];
  /** The fixed slots that belong to it, which lose their score too. */
  fixed: AttemptDraw[];
}

/** Shows each change at once, and saves them one after another in order. */
export function useAttemptActions(attemptId: string) {
  const queryClient = useQueryClient();
  const organization = useOrganization();
  const queryKey = attemptKey(organization.id, attemptId);
  const mutationKey = ["attempt", attemptId];
  const scope = { id: `attempt-${attemptId}` };
  const param = { id: attemptId };

  const getShown = () => queryClient.getQueryData<AttemptDetail>(queryKey);
  const changeShown = (update: (attempt: AttemptDetail) => AttemptDetail) =>
    queryClient.setQueryData<AttemptDetail>(
      queryKey,
      (attempt) => attempt && update(attempt),
    );
  /** A score queued behind a replacement is dropped. */
  function isShown(draw: AttemptDraw) {
    const attempt = getShown();
    return attempt !== undefined && isStillAsked(attempt, draw);
  }

  // Draws with a change the server doesn't have. The ref is for callbacks that
  // run between renders.
  const unsavedRef = useRef<ReadonlySet<string>>(new Set());
  const [unsaved, setUnsaved] = useState<ReadonlySet<string>>(new Set());
  function markUnsaved(draws: AttemptDraw[], isUnsaved: boolean) {
    const next = new Set(unsavedRef.current);
    for (const { id } of draws) {
      if (isUnsaved) next.add(id);
      else next.delete(id);
    }
    unsavedRef.current = next;
    setUnsaved(next);
  }

  // Whether a change was dropped because its question was replaced elsewhere,
  // like in another tab or by a request whose response got lost.
  const [hasLostChange, setHasLostChange] = useState(false);
  function loseChanges(draws: AttemptDraw[]) {
    markUnsaved(draws, false);
    setHasLostChange(true);
  }

  async function refresh() {
    // With more changes on the way, the last one does this.
    const isLast = () => queryClient.isMutating({ mutationKey }) === 1;
    if (!isLast()) return;
    if (unsavedRef.current.size === 0) {
      await queryClient.invalidateQueries({ queryKey: orgKey(organization.id) });
      return;
    }
    const loaded = await getAttempt(attemptId).catch(() => null);
    const shown = getShown();
    if (
      !loaded ||
      !shown ||
      !isLast() ||
      // Showing it would leave this page, and the unsaved changes with it.
      loaded.status !== "in_progress" ||
      loaded.examinerId !== organization.userId
    ) {
      return;
    }
    const changed = openDraws(shown).filter(({ id }) =>
      unsavedRef.current.has(id),
    );
    const lost = changed.filter((draw) => !isStillAsked(loaded, draw));
    if (lost.length > 0) loseChanges(lost);
    queryClient.setQueryData<AttemptDetail>(
      queryKey,
      keepChanges(loaded, changed),
    );
  }

  useBlocker({
    shouldBlockFn: () =>
      unsavedRef.current.size > 0 &&
      !window.confirm("Kaydedilemeyen değişiklikler silinsin mi?"),
    enableBeforeUnload: () =>
      unsavedRef.current.size > 0 || queryClient.isMutating({ mutationKey }) > 0,
  });

  async function saveScore(draw: AttemptDraw, input: ScoreInput) {
    try {
      await request(
        parseResponse(
          api.attempts[":id"].draws[":drawId"].$patch({
            param: { ...param, drawId: draw.id },
            json: { ...input, revision: draw.revision },
          }),
        ),
      );
    } catch (error) {
      const code = errorCode(error);
      if (code !== "draw_changed" && code !== "draw_closed") throw error;
      // Saving it again would fail the same way.
      loseChanges([draw]);
      changeShown((attempt) => closeDraws(attempt, [draw]));
    }
  }

  const score = useMutation({
    mutationKey,
    scope,
    mutationFn: async ({
      draw,
      input,
    }: {
      draw: AttemptDraw;
      input: ScoreInput;
    }) => {
      if (isShown(draw)) await saveScore(draw, input);
    },
    onMutate: async ({ draw, input }) => {
      if (!isShown(draw)) return;
      setHasLostChange(false);
      changeShown((attempt) =>
        updateDraw(attempt, draw.id, (current) => applyScore(current, input)),
      );
      await queryClient.cancelQueries({ queryKey });
    },
    onError: (_error, { draw }) => markUnsaved([draw], true),
    onSettled: refresh,
  });

  const retry = useMutation({
    mutationKey,
    scope,
    mutationFn: async () => {
      const attempt = getShown();
      for (const draw of attempt ? openDraws(attempt) : []) {
        if (!unsavedRef.current.has(draw.id)) continue;
        await saveScore(
          draw,
          draw.criteria.length > 0
            ? { marks: draw.marks, note: draw.note }
            : { points: draw.points, note: draw.note },
        );
        markUnsaved([draw], false);
      }
      score.reset();
    },
    onSettled: refresh,
  });

  // Slots being drawn for, so that coming back to one doesn't ask twice.
  const drawingRef = useRef(new Set<string>());
  const draw = useMutation({
    mutationKey,
    scope,
    mutationFn: (slotId: string) =>
      request(
        parseResponse(
          api.attempts[":id"].slots[":slotId"].draw.$post({
            param: { ...param, slotId },
          }),
        ),
      ),
    onSettled: async (_draw, _error, slotId) => {
      await refresh();
      drawingRef.current.delete(slotId);
    },
  });
  function drawSlot(slotId: string) {
    if (drawingRef.current.has(slotId)) return;
    drawingRef.current.add(slotId);
    draw.mutate(slotId);
  }

  const replace = useMutation({
    mutationKey,
    scope,
    /** Gives what changes on screen until the attempt is loaded again. */
    mutationFn: async ({ part, replaced }: Replacement) => {
      const route = api.attempts[":id"].draws[":drawId"];
      const drawParam = { param: { ...param, drawId: replaced[0]!.id } };
      if (part === "number") {
        const saved = await request(
          parseResponse(route["replace-number"].$post(drawParam)),
        );
        return (attempt: AttemptDetail) =>
          updateDraw(attempt, saved.id, (current) => ({ ...current, ...saved }));
      }
      await request(parseResponse(route.reroll.$post(drawParam)));
      return (attempt: AttemptDetail) => closeDraws(attempt, replaced);
    },
    onSuccess: (update, { replaced, fixed }) => {
      markUnsaved([...replaced, ...fixed], false);
      changeShown((attempt) => update(clearDraws(attempt, fixed)));
    },
    onSettled: refresh,
  });
  const finish = useMutation({
    mutationKey,
    scope,
    mutationFn: async () => {
      if (unsavedRef.current.size > 0) {
        throw new Error("Önce kaydedilemeyen değişiklikleri kaydedin.");
      }
      return request(
        parseResponse(api.attempts[":id"].finish.$post({ param })),
      );
    },
    onSettled: refresh,
  });
  const cancel = useMutation({
    mutationKey,
    scope,
    mutationFn: () =>
      request(parseResponse(api.attempts[":id"].cancel.$post({ param }))),
    onSuccess: () => {
      unsavedRef.current = new Set();
    },
    onSettled: refresh,
  });

  return {
    score,
    retry,
    draw,
    drawSlot,
    replace,
    finish,
    cancel,
    hasUnsaved: unsaved.size > 0,
    hasLostChange,
    isSaving: useIsMutating({ mutationKey }) > 0,
  };
}
