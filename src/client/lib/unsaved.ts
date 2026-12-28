import { useBlocker } from "@tanstack/react-router";
import { useRef } from "react";

/** Asks before leaving while `current` is true. A ref, so a save can clear it and navigate at once. */
export function useUnsavedChanges() {
  const unsavedRef = useRef(false);
  useBlocker({
    shouldBlockFn: () =>
      unsavedRef.current &&
      !window.confirm("Kaydedilmemiş değişiklikler silinsin mi?"),
    enableBeforeUnload: () => unsavedRef.current,
  });
  return unsavedRef;
}
