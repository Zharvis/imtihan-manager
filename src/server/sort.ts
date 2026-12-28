const collator = new Intl.Collator("tr", { numeric: true });

/** Sorts by Turkish spelling, with 9-A before 10-A. */
export function sortByName<T>(rows: T[], name: (row: T) => string) {
  return rows.sort((a, b) => collator.compare(name(a), name(b)));
}
