import { fillNumber, type NumberRange } from "../../shared/number-question.ts";
import { Muted } from "./page.tsx";

/** The set a drawn question came from, unless it's called like the question itself. */
export function SetTitle({
  draw,
}: {
  draw: { setTitle: string | null; questionText: string } & NumberRange;
}) {
  const { setTitle, questionText, minNumber, maxNumber } = draw;
  // A set called like its number question has the range in its name.
  const bankText = fillNumber(questionText, { minNumber, maxNumber });
  if (!setTitle || setTitle === bankText) return null;
  return (
    <Muted className="block wrap-anywhere">
      Soru seti: <bdi>{setTitle}</bdi>
    </Muted>
  );
}
