import { Choice } from "./choice.tsx";

export function ArchiveFilter({
  archived,
  onChange,
}: {
  archived: boolean;
  onChange: (archived: boolean) => void;
}) {
  return (
    <Choice
      label="Durum"
      options={[
        { value: "active", label: "Etkin" },
        { value: "archived", label: "Arşiv" },
      ]}
      value={archived ? "archived" : "active"}
      onChange={(value) => onChange(value === "archived")}
    />
  );
}
