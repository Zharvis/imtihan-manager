import { useIsMutating, useQueryClient } from "@tanstack/react-query";
import { useBlocker } from "@tanstack/react-router";
import { parseResponse } from "hono/client";
import { useState, useSyncExternalStore } from "react";
import { api, errorCode, request } from "./api.ts";
import { createAttemptQueue, type AttemptServer } from "./attempt-queue.ts";
import { useOrganization } from "./organization.ts";
import { attemptKey, getAttempt, orgKey } from "./queries.ts";

function attemptServer(id: string): AttemptServer {
  const route = api.attempts[":id"];
  const param = { id };
  return {
    load: () => getAttempt(id),
    draw: (slotId) =>
      request(
        parseResponse(
          route.slots[":slotId"].draw.$post({ param: { ...param, slotId } }),
        ),
      ),
    score: async ({ id: drawId, revision }, input) => {
      try {
        await request(
          parseResponse(
            route.draws[":drawId"].$patch({
              param: { ...param, drawId },
              json: { ...input, revision },
            }),
          ),
        );
        return "saved";
      } catch (error) {
        const code = errorCode(error);
        if (code === "draw_changed" || code === "draw_closed") return "stale";
        throw error;
      }
    },
    replaceNumber: (drawId) =>
      request(
        parseResponse(
          route.draws[":drawId"]["replace-number"].$post({
            param: { ...param, drawId },
          }),
        ),
      ),
    reroll: (drawId) =>
      request(
        parseResponse(
          route.draws[":drawId"].reroll.$post({ param: { ...param, drawId } }),
        ),
      ),
    finish: () => request(parseResponse(route.finish.$post({ param }))),
    cancel: () => request(parseResponse(route.cancel.$post({ param }))),
  };
}

/**
 * The attempt's queue of changes. Asks before leaving would lose one. It stays
 * with its first attempt, so give the component a key with the attempt's ID.
 */
export function useAttemptActions(attemptId: string) {
  const queryClient = useQueryClient();
  const organization = useOrganization();
  const [queue] = useState(() =>
    createAttemptQueue({
      queryClient,
      queryKey: attemptKey(organization.id, attemptId),
      refreshKey: orgKey(organization.id),
      attemptId,
      userId: organization.userId,
      server: attemptServer(attemptId),
    }),
  );
  const { runs, unsaved, hasLostChange } = useSyncExternalStore(
    queue.subscribe,
    queue.getState,
  );
  const isSaving = useIsMutating({ mutationKey: queue.mutationKey }) > 0;

  useBlocker({
    shouldBlockFn: () =>
      queue.hasUnsaved() &&
      !window.confirm("Kaydedilemeyen değişiklikler silinsin mi?"),
    enableBeforeUnload: () => queue.hasUnsaved() || queue.isSaving(),
  });

  const { statusOf, score, retry, drawSlot, replace, finish, cancel } = queue;
  return {
    runs,
    hasUnsaved: unsaved.size > 0,
    hasLostChange,
    isSaving,
    /** Whether a question is on its way, new or in place of another. */
    isDrawing: Boolean(runs.draw?.isPending || runs.replace?.isPending),
    statusOf,
    score,
    retry,
    drawSlot,
    replace,
    finish,
    cancel,
  };
}
