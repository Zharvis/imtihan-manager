/** The same for names that differ only in case or spacing, by Turkish rules. */
export const nameKey = (name: string) =>
  name.trim().replace(/\s+/g, " ").toLocaleLowerCase("tr");
