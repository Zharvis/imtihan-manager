// Every form control in components/ui, disabled. `disabled-controls.spec.ts` opens it.
import type { ReactNode } from "react";
import { createRoot } from "react-dom/client";
import "../../../src/client/styles.css";
import { AlertDialog, AlertDialogTrigger } from "../../../src/client/components/ui/alert-dialog.tsx";
import { Button } from "../../../src/client/components/ui/button.tsx";
import { Checkbox, CheckboxChip } from "../../../src/client/components/ui/checkbox.tsx";
import { Dialog, DialogTrigger } from "../../../src/client/components/ui/dialog.tsx";
import {
  Input,
  NumberInput,
  PasswordInput,
  SearchInput,
  Textarea,
} from "../../../src/client/components/ui/input.tsx";
import {
  AvatarMenuTrigger,
  Menu,
  MenuContent,
  MenuItem,
  MenuTrigger,
} from "../../../src/client/components/ui/menu.tsx";
import {
  SegmentedControl,
  SegmentedControlItem,
} from "../../../src/client/components/ui/segmented-control.tsx";
import { Select, SelectTrigger } from "../../../src/client/components/ui/select.tsx";
import { Slider } from "../../../src/client/components/ui/slider.tsx";
import { Switch } from "../../../src/client/components/ui/switch.tsx";
import { Tabs, TabsList, TabsTab } from "../../../src/client/components/ui/tabs.tsx";

/** By file. Null for one without a control that can be disabled. */
const CONTROLS: Record<string, Record<string, ReactNode> | null> = {
  "alert-dialog": {
    "alert dialog trigger": (
      <AlertDialog>
        <AlertDialogTrigger disabled>Sil</AlertDialogTrigger>
      </AlertDialog>
    ),
  },
  "app-link": null,
  button: {
    button: <Button disabled>Kaydet</Button>,
    "solid button": <Button variant="solid" disabled>Kaydet</Button>,
    "quiet button": <Button variant="quiet" disabled>Kaydet</Button>,
  },
  card: null,
  checkbox: {
    checkbox: <Checkbox aria-label="Seç" disabled />,
    "checkbox chip": <CheckboxChip disabled>Seç</CheckboxChip>,
  },
  dialog: {
    "dialog trigger": (
      <Dialog>
        <DialogTrigger disabled>Ekle</DialogTrigger>
      </Dialog>
    ),
  },
  field: null,
  icons: null,
  input: {
    input: <Input aria-label="Ad" disabled />,
    "search input": <SearchInput aria-label="Ara" disabled />,
    textarea: <Textarea aria-label="Metin" disabled />,
    "number input": <NumberInput aria-label="Puan" defaultValue={5} disabled />,
    "compact number input": (
      <NumberInput aria-label="Puan" defaultValue={5} compact disabled />
    ),
    "password input": <PasswordInput aria-label="Parola" disabled />,
  },
  list: null,
  menu: {
    "menu trigger": (
      <Menu>
        <MenuTrigger disabled>Menü</MenuTrigger>
      </Menu>
    ),
    "avatar menu trigger": (
      <Menu>
        <AvatarMenuTrigger initials="AB" aria-label="Hesap" disabled />
      </Menu>
    ),
    "menu item": (
      <Menu defaultOpen>
        <MenuTrigger>Menü</MenuTrigger>
        <MenuContent>
          <MenuItem disabled>Sil</MenuItem>
        </MenuContent>
      </Menu>
    ),
  },
  progress: null,
  "segmented-control": {
    "segmented control": (
      <SegmentedControl aria-label="Puan" defaultValue="1" disabled>
        <SegmentedControlItem value="1">1</SegmentedControlItem>
        <SegmentedControlItem value="2">2</SegmentedControlItem>
      </SegmentedControl>
    ),
  },
  select: {
    select: (
      <Select disabled>
        <SelectTrigger aria-label="Sınıf" />
      </Select>
    ),
  },
  slider: {
    slider: <Slider aria-label="Puan" defaultValue={5} disabled />,
  },
  status: null,
  switch: {
    switch: <Switch aria-label="Uygula" disabled />,
  },
  table: null,
  tabs: {
    tab: (
      <Tabs defaultValue="1">
        <TabsList>
          <TabsTab value="1" disabled>Bir</TabsTab>
        </TabsList>
      </Tabs>
    ),
  },
  tree: null,
};

const files = Object.keys(
  import.meta.glob("../../../src/client/components/ui/*.tsx"),
).map((path) => path.replace(/^.*\/|\.tsx$/g, ""));
const unlisted = files.filter((file) => !(file in CONTROLS));

createRoot(document.getElementById("root")!).render(
  <main data-unlisted={unlisted.join(" ")}>
    {Object.values(CONTROLS).flatMap((controls) =>
      Object.entries(controls ?? {}).map(([name, control]) => (
        <section key={name} aria-label={name} style={{ padding: 8 }}>
          {control}
        </section>
      )),
    )}
  </main>,
);
