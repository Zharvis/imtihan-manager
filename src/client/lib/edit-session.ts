export interface EditState<Check> {
  /** From the start of a save until it failed, or what it changed is loaded again. */
  isSaving: boolean;
  /** Why the last save failed. An edit keeps it, the next save doesn't. */
  error: Error | null;
  /** The last save, while nothing was edited since. */
  saved: { check?: Check } | null;
}

/**
 * What an editor has changed and saved. Saves run one at a time, and an edit
 * made during one stays unsaved. `refresh` loads what a save can have changed.
 */
export function createEditSession<Check = never>(
  refresh: () => Promise<unknown>,
) {
  let state: EditState<Check> = { isSaving: false, error: null, saved: null };
  let isEdited = false;
  // Apart from `isSaving`, which goes on after the server has confirmed.
  let isSending = false;
  const listeners = new Set<() => void>();
  function update(changes: Partial<EditState<Check>>) {
    state = { ...state, ...changes };
    for (const listener of listeners) listener();
  }

  return {
    getState: () => state,
    /** While nobody listens, the page counts as left. */
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    /** Whether leaving now could lose an edit. */
    hasUnsaved: () => isEdited || isSending,

    edited() {
      isEdited = true;
      if (state.saved) update({ saved: null });
    },

    /**
     * Saves with `send`, then asks `check` about what was saved. Gives the save
     * to act on, like by leaving the page. Null if anything failed, if the page
     * was edited or left since, or if it did nothing because another save runs.
     */
    async save(send: () => Promise<unknown>, check?: () => Promise<Check>) {
      if (state.isSaving) return null;
      isEdited = false;
      isSending = true;
      update({ isSaving: true, error: null, saved: null });
      let saved: EditState<Check>["saved"];
      try {
        try {
          await send();
        } catch (failure) {
          isEdited = true;
          throw failure;
        } finally {
          isSending = false;
        }
        saved = check ? { check: await check() } : {};
      } catch (failure) {
        update({ isSaving: false, error: failure as Error });
        // It can have been saved all the same, but the error shouldn't wait.
        void refresh();
        return null;
      }
      await refresh();
      if (isEdited) saved = null;
      update({ isSaving: false, saved });
      return listeners.size > 0 ? saved : null;
    },
  };
}
