# Design tokens

Every color in `src/client/styles.css`: the palette, and the semantic tokens that components use. `DESIGN.md` has the rules for using them, what each color means and the contrast they need.

## Palette

`neutral` is Tailwind's own, so it needs no definition. The others go in Tailwind's `@theme`:

| Step | `neutral`         |
| ---- | ----------------- |
| 50   | `oklch(0.985 0 0)` |
| 100  | `oklch(0.97 0 0)`  |
| 200  | `oklch(0.922 0 0)` |
| 300  | `oklch(0.87 0 0)`  |
| 400  | `oklch(0.708 0 0)` |
| 500  | `oklch(0.556 0 0)` |
| 600  | `oklch(0.439 0 0)` |
| 700  | `oklch(0.371 0 0)` |
| 800  | `oklch(0.269 0 0)` |
| 900  | `oklch(0.205 0 0)` |
| 950  | `oklch(0.145 0 0)` |

```css
@theme {
  /* Teal green: main actions, the current page, links, focus, progress */
  --color-accent-50: oklch(0.975 0.012 178);
  --color-accent-100: oklch(0.945 0.028 178);
  --color-accent-200: oklch(0.895 0.048 178);
  --color-accent-300: oklch(0.83 0.072 178);
  --color-accent-400: oklch(0.75 0.095 178);
  --color-accent-500: oklch(0.55 0.095 178);
  --color-accent-600: oklch(0.475 0.083 178);
  --color-accent-700: oklch(0.41 0.072 178);
  --color-accent-800: oklch(0.36 0.062 178);
  --color-accent-900: oklch(0.31 0.052 178);
  --color-accent-950: oklch(0.24 0.038 178);

  /* Blue: information, an exam in progress */
  --color-info-50: oklch(0.97 0.014 260);
  --color-info-100: oklch(0.935 0.03 260);
  --color-info-200: oklch(0.885 0.056 260);
  --color-info-300: oklch(0.81 0.095 260);
  --color-info-400: oklch(0.71 0.15 260);
  --color-info-500: oklch(0.63 0.195 260);
  --color-info-600: oklch(0.555 0.215 260);
  --color-info-700: oklch(0.49 0.2 260);
  --color-info-800: oklch(0.43 0.17 260);
  --color-info-900: oklch(0.37 0.14 260);
  --color-info-950: oklch(0.28 0.09 260);

  /* Red: errors and destructive actions */
  --color-danger-50: oklch(0.97 0.013 27);
  --color-danger-100: oklch(0.935 0.03 27);
  --color-danger-200: oklch(0.885 0.06 27);
  --color-danger-300: oklch(0.81 0.105 27);
  --color-danger-400: oklch(0.71 0.18 27);
  --color-danger-500: oklch(0.63 0.22 27);
  --color-danger-600: oklch(0.555 0.21 27);
  --color-danger-700: oklch(0.49 0.185 27);
  --color-danger-800: oklch(0.43 0.16 27);
  --color-danger-900: oklch(0.38 0.135 27);
  --color-danger-950: oklch(0.26 0.09 27);

  /* Amber: needs attention, nothing has failed */
  --color-warning-50: oklch(0.985 0.02 95);
  --color-warning-100: oklch(0.96 0.055 95);
  --color-warning-200: oklch(0.92 0.11 93);
  --color-warning-300: oklch(0.875 0.15 90);
  --color-warning-400: oklch(0.82 0.165 83);
  --color-warning-500: oklch(0.76 0.16 75);
  --color-warning-600: oklch(0.66 0.14 68);
  --color-warning-700: oklch(0.55 0.115 62);
  --color-warning-800: oklch(0.47 0.097 60);
  --color-warning-900: oklch(0.41 0.082 60);
  --color-warning-950: oklch(0.28 0.055 60);

  /* Green: done */
  --color-success-50: oklch(0.98 0.018 150);
  --color-success-100: oklch(0.96 0.042 150);
  --color-success-200: oklch(0.92 0.08 150);
  --color-success-300: oklch(0.865 0.13 150);
  --color-success-400: oklch(0.79 0.17 150);
  --color-success-500: oklch(0.7 0.17 150);
  --color-success-600: oklch(0.6 0.15 150);
  --color-success-700: oklch(0.52 0.128 150);
  --color-success-800: oklch(0.44 0.105 150);
  --color-success-900: oklch(0.39 0.088 150);
  --color-success-950: oklch(0.26 0.058 150);
}
```

## Semantic tokens

`--ui-*` tokens belong to ui-sdk and style its components. `--app-*` tokens are ours, for what ui-sdk has no token for. Use them as `bg-(--app-canvas)` or `text-(--ui-muted-foreground)`.

| Token                     | Light                | Dark                  | Use                                          |
| ------------------------- | -------------------- | --------------------- | -------------------------------------------- |
| `--app-canvas`            | neutral-50           | neutral-950           | The page behind everything                   |
| `--ui-background`         | white                | neutral-900           | Cards, fields, buttons, popups               |
| `--app-band`              | `oklch(0.978 0 0)`   | `oklch(0.235 0 0)`    | The band on top of a card, table headers     |
| `--ui-muted`              | neutral-100          | neutral-800           | Hover and quiet fills                        |
| `--ui-foreground`         | neutral-950          | neutral-50            | Text                                         |
| `--ui-muted-foreground`   | neutral-600          | neutral-400           | Secondary text, hints, placeholders          |
| `--ui-border`             | neutral-200          | `oklch(1 0 0 / 0.12)` | Dividers, card and popup edges               |
| `--ui-input`              | `oklch(0.62 0 0)`    | `oklch(0.56 0 0)`     | Edges of controls                            |
| `--ui-primary`            | accent-600           | accent-500            | Main button, checked boxes, progress, the current tab |
| `--app-primary-hover`     | accent-700           | accent-600            | Main button on hover                         |
| `--ui-primary-foreground` | white                | white                 | Text and icons on primary                    |
| `--app-link`              | accent-700           | accent-400            | Links in text                                |
| `--app-avatar-surface`    | accent-100           | accent-900            | The user's initials in the header            |
| `--app-avatar-hover`      | accent-200           | accent-800            | The same on hover and while its menu is open |
| `--app-avatar-text`       | accent-700           | accent-200            | The initials themselves                      |
| `--ui-ring`               | accent-600           | accent-400            | Focus outline                                |
| `--ui-ring-border`        | accent-600           | accent-400            | Border of a focused field                    |
| `--ui-destructive`        | danger-700           | danger-400            | Error text, invalid fields, destructive buttons |
| `--ui-overlay`            | `oklch(0 0 0 / 0.4)` | `oklch(0 0 0 / 0.6)`  | Behind a dialog                              |

Status messages and badges use a set of three, where `<status>` is `info`, `danger`, `warning` or `success`:

| Token                    | Light | Dark | Use           |
| ------------------------ | ----- | ---- | ------------- |
| `--app-<status>-surface` | 50    | 950  | Background    |
| `--app-<status>-border`  | 200   | 800  | Edge          |
| `--app-<status>-text`    | 700   | 300  | Text and icon |
