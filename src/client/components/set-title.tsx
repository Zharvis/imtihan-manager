import { Muted } from "./page.tsx";

/** The set a drawn question came from, unless it's called like the question itself. */
export function SetTitle({
  draw,
}: {
  draw: { setTitle: string | null; questionText: string };
}) {
  if (!draw.setTitle || draw.setTitle === draw.questionText) return null;
  return (
    <Muted className="block wrap-anywhere">
      Soru seti: <bdi>{draw.setTitle}</bdi>
    </Muted>
  );
}
