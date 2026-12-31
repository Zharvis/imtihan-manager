import { useQueryClient } from "@tanstack/react-query";
import { useBlocker } from "@tanstack/react-router";
import { useState, useSyncExternalStore } from "react";
import { createEditSession } from "./edit-session.ts";
import { useOrganization } from "./organization.ts";
import { orgKey } from "./queries.ts";

/** An editor's session. Asks before leaving would lose an edit. */
export function useEditSession<Check = never>() {
  const queryClient = useQueryClient();
  const { id } = useOrganization();
  const [session] = useState(() =>
    createEditSession<Check>(() =>
      queryClient.invalidateQueries({ queryKey: orgKey(id) }),
    ),
  );
  const state = useSyncExternalStore(session.subscribe, session.getState);
  useBlocker({
    shouldBlockFn: () =>
      session.hasUnsaved() &&
      !window.confirm("Kaydedilmemiş değişiklikler silinsin mi?"),
    enableBeforeUnload: session.hasUnsaved,
  });
  return { ...state, edited: session.edited, save: session.save };
}
