import { nameKey } from "./names.js";

/** Names from the field down, like ["Matematik", "Kalkülüs"]. */
export type PlacePath = string[];

/** The same for paths whose names differ only in case or spacing. */
export const pathKey = (path: PlacePath) => path.map(nameKey).join("\n");

/** The IDs of places by the key of their path. The first of a name wins. */
export function placeIdsByPath(
  places: { id: string; parentId: string | null; name: string }[],
) {
  const byId = new Map(places.map((place) => [place.id, place]));
  const pathOf = (id: string): PlacePath => {
    const { parentId, name } = byId.get(id)!;
    return parentId ? [...pathOf(parentId), name] : [name];
  };
  const ids = new Map<string, string>();
  for (const { id } of places) {
    const key = pathKey(pathOf(id));
    if (!ids.has(key)) ids.set(key, id);
  }
  return ids;
}

/** Paths that don't exist yet, parents before what's below them. */
export function missingPaths(
  paths: PlacePath[],
  existing: ReadonlyMap<string, string>,
) {
  const missing = new Map<string, PlacePath>();
  for (const path of paths) {
    for (let depth = 1; depth <= path.length; depth++) {
      const part = path.slice(0, depth);
      const key = pathKey(part);
      if (!existing.has(key) && !missing.has(key)) missing.set(key, part);
    }
  }
  return [...missing.values()];
}
