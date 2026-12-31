import { useState, type ReactNode } from "react";
import {
  ALL,
  ancestorIds,
  childrenOf,
  placeOptions,
  placePath,
  questionsIn,
  UNCATEGORIZED,
  type BankQuestion,
  type Place,
} from "../lib/places.ts";
import { SearchSelectField, TextField } from "./fields.tsx";
import { Muted } from "./page.tsx";
import { Button } from "./ui/button.tsx";
import { Card } from "./ui/card.tsx";
import { cn } from "./ui/cn.ts";
import {
  Tree,
  TreeGroup,
  TreeItem,
  TreeItemIndicator,
  TreeItemLabel,
} from "./ui/tree.tsx";

interface QuestionBrowserProps {
  places: Place[];
  /** All of them, for the counts. */
  questions: BankQuestion[];
  /** A place's ID, ALL or UNCATEGORIZED. */
  filter: string;
  onFilterChange: (filter: string) => void;
  search: string;
  onSearchChange: (search: string) => void;
  /** What the list holds. A question unless told otherwise. */
  noun?: string;
  /** Puts the tree on a white panel, straight on the page. A dialog is one already. */
  surface?: boolean;
  /** Shown under the tree. */
  treeActions?: ReactNode;
  /** Shown beside the search box. */
  filters?: ReactNode;
  children: ReactNode;
}

/** The tree of places and a search box, beside a list of questions. */
export function QuestionBrowser({
  places,
  questions,
  filter,
  onFilterChange,
  search,
  onSearchChange,
  noun = "soru",
  surface,
  treeActions,
  filters,
  children,
}: QuestionBrowserProps) {
  // Only matters on narrow screens, where the tree is folded away.
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useOpenBranches(places, filter);
  const count = (value: string) =>
    questionsIn(questions, places, value).length;
  const current =
    filter === ALL
      ? "Tüm sorular"
      : placePath(places, filter === UNCATEGORIZED ? null : filter);

  const Frame = surface ? Card : "div";

  return (
    <div className="grid items-start gap-6 md:grid-cols-[16rem_minmax(0,1fr)]">
      <div className="flex min-w-0 flex-col gap-3">
        <Button
          className="self-start md:hidden"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          Konular: {current}
        </Button>
        <Frame className={cn("flex-col md:flex", open ? "flex" : "hidden", surface && "p-2")}>
          <Tree
            aria-label="Alanlar, dersler ve konular"
            value={filter}
            expanded={expanded}
            onExpandedChange={setExpanded}
            onValueChange={(value) => {
              setOpen(false);
              onFilterChange(value);
            }}
          >
            <PlaceRow value={ALL} name="Tüm sorular" count={count(ALL)} noun={noun} />
            <PlaceRow
              value={UNCATEGORIZED}
              name="Kategorisiz"
              count={count(UNCATEGORIZED)}
              noun={noun}
            />
            <PlaceRows places={places} parentId={null} count={count} noun={noun} />
          </Tree>
          {treeActions && (
            <div className="mt-2 border-t border-(--ui-border) pt-2">
              {treeActions}
            </div>
          )}
        </Frame>
      </div>
      <div className="flex min-w-0 flex-col gap-4">
        <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
          <div className="grow basis-60">
            <TextField
              label="Soru ara"
              type="search"
              autoComplete="off"
              value={search}
              onValueChange={(value: string) => onSearchChange(value)}
            />
          </div>
          {filters && <div>{filters}</div>}
        </div>
        {children}
      </div>
    </div>
  );
}

/** Opens what hides the selected place, and the place itself when it gets a child. */
function useOpenBranches(places: Place[], filter: string) {
  const above = ancestorIds(places, filter);
  const children = childrenOf(places, filter).length;
  const [expanded, setExpanded] = useState(above);
  const [seen, setSeen] = useState({ filter, above: above.join(), children });
  if (
    seen.filter !== filter ||
    seen.above !== above.join() ||
    seen.children !== children
  ) {
    const gotChild = seen.filter === filter && children > seen.children;
    setSeen({ filter, above: above.join(), children });
    setExpanded([
      ...new Set([...expanded, ...above, ...(gotChild ? [filter] : [])]),
    ]);
  }
  return [expanded, setExpanded] as const;
}

function PlaceRows({
  places,
  parentId,
  count,
  noun,
}: {
  places: Place[];
  parentId: string | null;
  count: (id: string) => number;
  noun: string;
}) {
  return childrenOf(places, parentId).map(({ id, name }) => (
    <PlaceRow key={id} value={id} name={name} count={count(id)} noun={noun}>
      {childrenOf(places, id).length > 0 && (
        <PlaceRows places={places} parentId={id} count={count} noun={noun} />
      )}
    </PlaceRow>
  ));
}

function PlaceRow({
  value,
  name,
  count,
  noun,
  children,
}: {
  value: string;
  name: string;
  count: number;
  noun: string;
  children?: ReactNode;
}) {
  return (
    <TreeItem value={value} label={name}>
      <TreeItemLabel>
        {children && <TreeItemIndicator />}
        <span className="min-w-0 grow wrap-anywhere">
          <bdi>{name}</bdi>
        </span>
        <Muted className="shrink-0 text-xs font-normal tabular-nums">
          {count}
          <span className="sr-only"> {noun}</span>
        </Muted>
      </TreeItemLabel>
      {children && <TreeGroup>{children}</TreeGroup>}
    </TreeItem>
  );
}

/** Where a question sits. Null is uncategorized. */
export function PlaceSelect({
  places,
  value,
  onValueChange,
}: {
  places: Place[];
  value: string | null;
  onValueChange: (value: string | null) => void;
}) {
  return (
    <SearchSelectField
      label="Alan, ders ya da konu"
      searchLabel="Alan, ders ya da konu ara"
      empty="Eşleşen kayıt yok."
      items={[
        { value: UNCATEGORIZED, label: "Kategorisiz" },
        ...placeOptions(places),
      ]}
      value={value ?? UNCATEGORIZED}
      onValueChange={(next) =>
        onValueChange(next === UNCATEGORIZED ? null : next)
      }
    />
  );
}
