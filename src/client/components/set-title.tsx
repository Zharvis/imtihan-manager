import type { NumberRange } from "../../shared/number-question.ts";
import { isSetNamedAfter } from "../lib/attempt-draws.ts";
import { Muted } from "./page.tsx";

/** The set a drawn question came from, unless it's called like the question itself. */
export function SetTitle({
  draw,
}: {
  draw: { setTitle: string | null; questionText: string } & NumberRange;
}) {
  if (!draw.setTitle || isSetNamedAfter(draw)) return null;
  return (
    <Muted className="block wrap-anywhere">
      Soru seti: <bdi>{draw.setTitle}</bdi>
    </Muted>
  );
}
