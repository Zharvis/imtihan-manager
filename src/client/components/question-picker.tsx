import { useState } from "react";
import {
  ALL,
  placePath,
  questionsIn,
  searchQuestions,
  type BankQuestion,
  type Place,
} from "../lib/places.ts";
import { Muted } from "./page.tsx";
import { QuestionBrowser } from "./question-browser.tsx";
import { Button } from "./ui/button.tsx";
import { Checkbox } from "./ui/checkbox.tsx";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogTitle,
} from "./ui/dialog.tsx";
import { List, ListRow } from "./ui/list.tsx";

interface QuestionPickerProps {
  open: boolean;
  slot: { name: string; questionIds: string[] } | undefined;
  places: Place[];
  questions: BankQuestion[];
  onChange: (questionIds: string[]) => void;
  onClose: () => void;
}

/** Picks a slot's questions from the bank. Every change applies at once. */
export function QuestionPicker({
  open,
  slot,
  places,
  questions,
  onChange,
  onClose,
}: QuestionPickerProps) {
  const [filter, setFilter] = useState(ALL);
  const [search, setSearch] = useState("");
  const [onlyPicked, setOnlyPicked] = useState(false);
  const picked = new Set(slot?.questionIds);
  const shown = searchQuestions(
    questionsIn(questions, places, filter),
    search,
  ).filter(({ id }) => !onlyPicked || picked.has(id));
  const shownIds = new Set(shown.map(({ id }) => id));
  const missing = shown.filter(({ id }) => !picked.has(id));
  const pickedCount = questions.filter(({ id }) => picked.has(id)).length;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) return;
        setOnlyPicked(false);
        onClose();
      }}
    >
      <DialogContent className="w-[min(60rem,calc(100%-2rem))]">
        <DialogTitle>{slot?.name} için sorular</DialogTitle>
        <QuestionBrowser
          places={places}
          questions={questions}
          filter={filter}
          onFilterChange={setFilter}
          search={search}
          onSearchChange={setSearch}
        >
          <div className="flex flex-wrap items-center gap-2">
            <Button
              disabled={missing.length === 0}
              onClick={() =>
                onChange([...picked, ...missing.map(({ id }) => id)])
              }
            >
              Listelenenlerin hepsini seç
            </Button>
            <Button
              disabled={missing.length === shown.length}
              onClick={() =>
                onChange([...picked].filter((id) => !shownIds.has(id)))
              }
            >
              Listelenenleri bırak
            </Button>
            <label className="flex items-center gap-2">
              <Checkbox
                checked={onlyPicked}
                onCheckedChange={(next) => setOnlyPicked(next === true)}
              />
              Yalnızca seçilenler
            </label>
          </div>
          {shown.length === 0 ? (
            <Muted>
              {questions.length === 0
                ? "Henüz soru yok. Önce Sorular sayfasından soru ekleyin."
                : "Eşleşen soru yok."}
            </Muted>
          ) : (
            <List label="Seçilebilecek sorular">
              {shown.map(({ id, text, placeId }) => (
                <ListRow key={id}>
                  <label className="flex min-w-0 grow items-start gap-3">
                    <Checkbox
                      aria-label={text}
                      className="mt-0.5"
                      checked={picked.has(id)}
                      onCheckedChange={(next) =>
                        onChange(
                          next === true
                            ? [...picked, id]
                            : [...picked].filter((other) => other !== id),
                        )
                      }
                    />
                    <span className="min-w-0 wrap-anywhere">
                      <bdi>{text}</bdi> <Muted>{placePath(places, placeId)}</Muted>
                    </span>
                  </label>
                </ListRow>
              ))}
            </List>
          )}
        </QuestionBrowser>
        <DialogFooter className="items-center">
          <Muted role="status">{pickedCount} soru seçili</Muted>
          <DialogClose variant="solid">Tamam</DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
