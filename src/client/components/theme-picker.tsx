import { setTheme, useTheme, type Theme } from "../lib/theme.ts";
import { MonitorIcon, MoonIcon, SunIcon } from "./ui/icons.tsx";
import {
  SegmentedControl,
  SegmentedControlItem,
} from "./ui/segmented-control.tsx";

const OPTIONS = [
  { value: "light", label: "Açık", Icon: SunIcon },
  { value: "dark", label: "Koyu", Icon: MoonIcon },
  { value: "system", label: "Sistem", Icon: MonitorIcon },
] as const;

export function ThemePicker() {
  const theme = useTheme();
  return (
    <SegmentedControl
      aria-label="Tema"
      className="self-center"
      value={theme}
      onValueChange={(value) => value && setTheme(value as Theme)}
    >
      {OPTIONS.map(({ value, label, Icon }) => (
        <SegmentedControlItem key={value} value={value} title={label}>
          <Icon />
          <span className="sr-only">{label}</span>
        </SegmentedControlItem>
      ))}
    </SegmentedControl>
  );
}
