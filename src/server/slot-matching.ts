export interface Shortage {
  /** Indexes of slots that together have fewer questions than slots. */
  slots: number[];
  available: number;
}

/**
 * Gives as many slots as possible a question of their own, where each slot
 * lists the IDs it can use. `filled` is how many got one.
 */
export function matchSlots(options: string[][]) {
  // A slot with at least as many options as there are slots can always go
  // last, so only the scarce ones need matching.
  const byOptions = options
    .map((ids, index) => ({ ids: [...new Set(ids)], index }))
    .sort((a, b) => b.ids.length - a.ids.length);
  let remaining = byOptions.length;
  while (remaining > 0) {
    const roomiest = byOptions[byOptions.length - remaining]!;
    if (roomiest.ids.length < remaining) break;
    remaining--;
  }
  const scarce = byOptions.slice(byOptions.length - remaining);

  const idsOf = new Map(scarce.map(({ ids, index }) => [index, ids]));
  const slotOf = new Map<string, number>();
  let filled = options.length - scarce.length;
  let shortages: Shortage[] = [];

  function place(slot: number, tried: Set<string>): boolean {
    for (const id of idsOf.get(slot)!) {
      if (tried.has(id)) continue;
      tried.add(id);
      const holder = slotOf.get(id);
      if (holder === undefined || place(holder, tried)) {
        slotOf.set(id, slot);
        return true;
      }
    }
    return false;
  }

  for (const { index } of scarce) {
    const tried = new Set<string>();
    if (place(index, tried)) {
      filled++;
      continue;
    }
    // Everything tried is held by other slots, which compete with this one.
    const slots = new Set([index, ...[...tried].map((id) => slotOf.get(id)!)]);
    const overlapping = shortages.filter((other) =>
      other.slots.some((slot) => slots.has(slot)),
    );
    for (const other of overlapping) {
      for (const slot of other.slots) slots.add(slot);
    }
    shortages = shortages.filter((other) => !overlapping.includes(other));
    shortages.push({
      slots: [...slots].sort((a, b) => a - b),
      available: new Set([...slots].flatMap((slot) => idsOf.get(slot)!)).size,
    });
  }
  shortages.sort((a, b) => a.slots[0]! - b.slots[0]!);
  return { filled, shortages };
}

export const canFillSlots = (options: string[][]) =>
  matchSlots(options).filled === options.length;
