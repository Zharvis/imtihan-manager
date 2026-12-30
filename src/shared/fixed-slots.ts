/**
 * What a fixed slot belongs to: the nearest slot before it in its section that
 * isn't fixed. Undefined when it stands alone.
 */
export const findOwner = <T>(
  slots: T[],
  index: number,
  isFixed: (slot: T) => boolean,
) => slots.slice(0, index).findLast((slot) => !isFixed(slot));

interface SectionSlot {
  id: string;
  linkId: string | null;
  /** Null unless it's a fixed slot. */
  heading: string | null;
}

export const isFixedSlot = ({ heading }: Pick<SectionSlot, "heading">) =>
  heading !== null;

/** The fixed slots of a section that belong to a slot, or to its whole set. */
export const fixedSlotsOf = <T extends SectionSlot>(
  sectionSlots: T[],
  { id, linkId }: Pick<SectionSlot, "id" | "linkId">,
) =>
  sectionSlots.filter((slot, index) => {
    if (!isFixedSlot(slot)) return false;
    const owner = findOwner(sectionSlots, index, isFixedSlot);
    return (
      owner !== undefined &&
      (owner.id === id || (linkId !== null && owner.linkId === linkId))
    );
  });
