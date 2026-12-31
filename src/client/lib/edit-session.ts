export interface EditState<Check> {
  /** From the start of a save until what it changed is loaded again. */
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
     * to act on, like by leaving the page. Null if anything failed, or if the
     * page was edited or left since.
     */
    async save(send: () => Promise<unknown>, check?: () => Promise<Check>) {
      if (state.isSaving) return null;
      isEdited = false;
      isSending = true;
      update({ isSaving: true, error: null, saved: null });
      let saved: EditState<Check>["saved"] = null;
      let error: Error | null = null;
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
        error = failure as Error;
      }
      await refresh();
      if (isEdited) saved = null;
      update({ isSaving: false, error, saved });
      return listeners.size > 0 ? saved : null;
    },
  };
}
