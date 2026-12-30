import { useMemo, useState } from "react";
import {
  readList,
  type ListContent,
  type ListKind,
  type Source,
} from "./pasted-list.ts";

/**
 * A bulk import's list with the admin's choices. Pass a memoized `kind`. Any
 * change clears the result of the last save.
 */
export function usePastedList<
  S extends Record<string, Source>,
  C extends ListContent,
>(kind: ListKind<S, C>, save: { isPending: boolean; reset: () => void }) {
  const [text, setText] = useState("");
  const [hasHeader, setHasHeader] = useState<boolean | null>(null);
  const [sources, setSources] = useState<Partial<S>>({});
  const list = useMemo(
    () => readList(text, { hasHeader, sources }, kind),
    [text, hasHeader, sources, kind],
  );
  const disabled = save.isPending;

  /** Runs a change to the page's own choices, like whether a list has answers. */
  function change(update: () => void) {
    if (!disabled) save.reset();
    update();
  }
  function fill(value: string) {
    setText(value);
    if (!value.trim()) setHasHeader(null);
  }

  return {
    list,
    change,
    /** After saving. The chosen columns stay, for another list like this one. */
    clear: () => fill(""),
    canSave: list.isReady && !disabled,
    textProps: {
      value: text,
      readOnly: disabled,
      onValueChange: (value: string) => change(() => fill(value)),
    },
    headerProps: {
      hasHeader: list.hasHeader,
      disabled,
      onHeaderChange: (checked: boolean) =>
        change(() => setHasHeader(checked)),
    },
    sourceProps: (part: keyof S) => ({
      source: list.sources[part],
      columns: list.columns,
      disabled,
      onChange: (source: Source) =>
        change(() => setSources({ ...sources, [part]: source })),
    }),
  };
}
