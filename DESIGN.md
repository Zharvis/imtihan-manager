# DESIGN.md

How the app looks and feels. Read this before building or changing UI. `AGENTS.md` covers how to build it (ui-sdk, agent marks, Turkish text).

The tokens live in `src/client/styles.css` and the components in `src/client/components/ui/`. When a value or rule changes, change it here and there together.

## Feel

A clean, modern SaaS tool: calm, precise and quick.

- **Neutral first.** White panels on a neutral off-white, with black and gray text. One deep green marks the main action, where you are and progress. Groups, selection and names in lists are neutral: gray fills, borders and weight set them apart. Color is never decoration, except behind the user's initials.
- **The student is in the room.** An examiner listens, reads and scores at the same time, so the exam screen shows the question and the score, and little else.
- **Dense, not cramped.** Text is 14px and controls are 32px high. Space separates groups before lines do, and lines before boxes.
- **Flat.** Borders separate surfaces. Shadows are only for things that float.
- **No surprises.** The same action looks the same and sits in the same place on every page.

Avoid gradients, glass effects, glows, colored shadows, illustrations, emoji and oversized marketing headings.

## Colors

Rules:

1. Write every color in `oklch()`. No hex, `rgb()` or `hsl()`. Where CSS can't be used, such as the `theme-color` meta tag, use the closest hex.
2. Neutrals have zero chroma in both themes: `oklch(L 0 0)`. That includes the page background. Tailwind's `neutral` is untinted; never use `gray`, `slate`, `zinc` or `stone`, or its newer tinted grays.
3. Components use semantic tokens, never a palette step or a literal color. If no token fits, add one here first.
4. Every token has a light and a dark value, written with `light-dark()`.

### Palette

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

### Semantic tokens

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

### What each color means here

| Color   | Use for                                                                 | Don't use for                          |
| ------- | ----------------------------------------------------------------------- | -------------------------------------- |
| Accent  | The main action, the current page or tab, links in text, checked boxes, progress bars; its tint for the user's initials | Scores, large areas, headings, filters, names and buttons that repeat in every row, decoration |
| Info    | An exam in progress, information                                        | Actions, links                         |
| Danger  | A failed save, an invalid field, deleting, cancelling an exam           | Low scores, cancelled or replaced rows |
| Warning | Something to look at before going on, like questions not yet scored     | Errors                                 |
| Success | A finished exam, a scored question                                      | High scores, every routine save        |
| Neutral | Everything else, including the selected score, cancelled exams and replaced questions |                                        |

**Points are never red or green.** The app records a score; it doesn't judge the student, who may see the screen. The accent is green, so a selected score is filled with `--ui-foreground` instead.

Color never carries meaning alone: pair it with text or an icon.

### Contrast

Text needs 4.5:1 and control edges, focus outlines and state fills need 3:1, in both themes. The pairs above meet this on the surfaces they're meant for. Check again when you change a value, and note:

- White text needs accent-500 or darker. Accent-400 is too light.
- Accent-600 is too dark for text and fills on dark surfaces. That is why `--ui-primary` is a step lighter there, and why `--app-link` exists.

## Typography

**Inter**, as a variable font served by the app, not by a font CDN. Load the `latin` and `latin-ext` subsets: Turkish `ğ`, `ş` and `İ` are in the second. The name appears in one token, so the font can be replaced there:

```css
--ui-font-sans: "Inter Variable", "Noto Naskh Arabic Variable", ui-sans-serif, system-ui, sans-serif;
```

**Noto Naskh Arabic** follows it for Arabic script, which Inter lacks. It loads only when a page has Arabic text, is enlarged to match Inter, and gets a line height of 1.9 so vowel marks fit.

Use `--ui-font-mono`, the system monospace font, only for codes and IDs.

| Weight | Class           | Use                                                 |
| ------ | --------------- | --------------------------------------------------- |
| 400    | `font-normal`   | Body text, table cells, the question                |
| 500    | `font-medium`   | Buttons, field labels, table headers, names in a list, navigation and tabs |
| 600    | `font-semibold` | Headings, dialog titles, totals, the current page and tab |
| 700    | `font-bold`     | One key number on a page, like the final result     |

Don't use weights below 400 or above 700.

| Role                    | Class       | Size / line height | Weight |
| ----------------------- | ----------- | ------------------ | ------ |
| The next student's name | `text-3xl`, `text-4xl` from `lg` | 30 / 36px, 36 / 40px | 600 |
| Page title (`h1`)       | `text-2xl`  | 24 / 32px          | 600    |
| The question being asked | `text-xl`  | 20 / 28px          | 400    |
| Section title (`h2`), dialog title | `text-lg`   | 18 / 28px          | 600    |
| Subsection title (`h3`) | `text-sm`   | 14 / 20px          | 600    |
| Card title and the name of a setting (`h2`) | `text-sm` | 14 / 20px   | 600, 500 for a setting |
| Subsection title on the main page | `text-base` | 16 / 24px        | 600    |
| Body and controls       | inherited   | 14 / 21px          | 400    |
| Badges, fine print      | `text-xs`   | 12 / 16px          | 500    |

- One `h1` per page. Page titles and the next student's name use `tracking-tight`; nothing else changes letter spacing. "Sıradaki öğrenci" is a heading that looks like muted text, so that the name under it stands out.
- Use `tabular-nums` for points, percentages and dates, and right-align number columns.
- Keep long text under about 70 characters a line (`max-w-prose`).
- Sentence case everywhere: "Yeni sınav", not "Yeni Sınav" or "YENİ SINAV".

## Space, shape and depth

- **Spacing** is in 4px steps. Use 8px (`gap-2`) within a group, 16px (`gap-4`) between fields and inside cards, and 24px (`gap-6`) between sections. Between the header and the page there are 16px, 24px from `sm` and 32px from `lg`. The card on the sign-in pages takes `size="medium"`, which has 24px inside. The next student's card takes `size="large"`, which has 20, 24 and 32px inside.
- **Page width** is `max-w-4xl`, centered, with 16px side padding, or 24px from `sm`. A page with a wide table (results, pasting a list) and the exam draft ask for `max-w-5xl` with `data-wide`, the main page for `max-w-6xl` with `data-widest`. The header spans the window. Sign-in pages use `max-w-sm`.
- **Corners**: `--ui-radius` is 6px, for controls. Cards and dialogs use 1.5 times that, 9px. Only badges, avatars and switches are fully round.
- **Depth**: page, then card (background and border), then popup (background, border and `--ui-shadow`). Shadows are neutral. Never put a card inside a card.

## Motion

- 150ms with `ease-out` for hover, press and small state changes; at most 200ms for popups and dialogs. Nothing loops except a loading indicator.
- Animate only `opacity`, `transform` and colors.
- With `prefers-reduced-motion: reduce`, drop movement. Fades may stay.
- Never delay a score or a move to the next question for an animation.

## Icons

Most buttons need only text. A button that adds something where it stands starts with a plus; one in a page's header doesn't. For the rest, use Lucide shapes as inline SVG in `currentColor`: 16px, stroke width 2, with square line ends to match the icons ui-sdk draws. An icon-only button needs an `aria-label`. They are in `src/client/components/ui/icons.tsx`. No icon package is installed.

## Components

Pages and shared components never import `@ui-sdk/react` or style its parts. They use our wrappers in `src/client/components/ui/`, which hold the tokens, variants, states and transitions once. Lint enforces this.

- **Missing a component?** Wrap it in `ui/` first, with only the parts and variants the app needs, then use the wrapper.
- **How a wrapper is styled.** ui-sdk's `web.css` gives the base look from the tokens. The wrapper adds only what differs, in Tailwind, with `cva` for variants. Classes that several wrappers share are in `src/client/components/ui/styles.ts`.
- **`className` on a wrapper is for layout**, like width or alignment. A new look is a new variant. `pnpm lint` checks this.
- **Forms** use the labelled fields in `src/client/components/fields.tsx`, which put the wrappers together with labels and Turkish errors.

- **Buttons.** At most one solid button (`variant="solid"`) per view: the main action. Others keep the default outline. `destructive` is for the button that confirms a destructive action; the button that opens the confirmation stays outlined, or quiet in a list row. Labels are verbs: "Sınavı bitir".
- **Quiet buttons.** `quiet` has no border and muted text. Use it for actions that repeat in every row, like "Arşivle" and "Sil", inside `RowActions`, so that the rows stand out instead of their buttons. Buttons that add a row or a card where they stand are quiet too, with a plus. One joined to an arrow with other kinds (`ButtonGroup`) is outlined, so that both parts read as one control.
- **Row menu.** In an editor, moving, copying and removing a row are behind one "⋯" button (`RowMenu`). Moving leaves the menu open, because a row often moves several steps.
- **Button sizes.** `default` is 32px high. `row` is 36px, or 44px on touch screens, for the action in a list row; `RowActions` gives it to its buttons. `inset` is 28px, for a button inside a field. `large` is 48px, only for the main page's next student.
- **Header.** White, with the menu beside the name. Below `lg` the menu is a second row that scrolls sideways. The current page has a 2px green line under it. At its right end, a round button with the user's initials opens their name, email, "Ayarlar" and signing out. It has a soft green tint, never the solid green of the main button, and no border. The tint deepens on hover and while open.
- **Tabs.** For parts of one list, with the count in the label. The current tab has a 2px green line under it. A list below takes `flush`, so there aren't two lines.
- **Progress.** A thin bar with both numbers above it, like "8 / 14". Only for how much is done, never for points.
- **Button order.** In dialogs, "Vazgeç" then the action, aligned right.
- **Forms.** On a white card. One column, except for two fields that form one range, such as a lowest and highest number, and for the fields of one row, which sit side by side while there is room. Label above the field, hint or error below it. Mark the optional fields, not the required ones.
- **Cards with a band.** A group of rows or fields that repeats, like an exam's sections or a set's questions, gets a card (`size="flush"`) with a light gray `CardBand` on top. It holds the title and what belongs to the whole group. At most one level: inside, lines separate.
- **Labels in rows.** Where the place already says which row it is, show a short label (`visibleLabel`), or none under a column title. The full `label`, like "1. bölüm, 2. soru en yüksek puanı", still names the field for screen readers and agents, and must contain the short one.
- **Tables and lists.** On a white panel when they stand on the page (`surface` for a list). On the main page only the next student has one, so its lists have lines alone. Horizontal lines only, no zebra stripes. Prefer them to a grid of cards. In a list, what opens the row is its name in medium weight, underlined on hover. Links in table cells are neutral too, with a thin line under them. Wide tables scroll inside their own container. Buttons for a table row stand in its last cell, a `TableCell` with `actions`, inside `RowActions`.
- **Badges.** Status only, with the status tokens and `text-xs`.
- **Selection.** Hover uses `--ui-muted`. Selected must be clearer than hover: a solid fill, a full outline or a heavier weight. Only the menu and tabs use a line under the text.
- **Focus.** Always visible, 2px, `--ui-ring`. Never remove an outline.
- **Disabled.** 50% opacity. When the reason isn't obvious, say it nearby.
- **Empty.** One sentence, and the action that fixes it if the user can take it.
- **Loading.** Plain "Yükleniyor…". Keep old content on screen while it refreshes.
- **Errors.** Next to what failed: what happened and what to do. Never only in a message that disappears.

### Main page

- It answers "who is next?" The next student's name is the largest text, with the only solid button under it.
- Next student on the left, the class beside it. On a phone: next student, class, exam progress.
- It never shows anyone's points, because the student may see the screen.
- Counts say whose they are: an examiner sees only their own exams. They are for the class picked, but the exam progress is for the whole exam.

### Exam draft

- Sections on the left, a summary on the right that stays in view: the total, each section's points, what's missing and the two save buttons. Below `lg` the summary comes last, so the total is also beside the page title.
- A section is a table: number, question, lowest, highest, menu. The columns line up in the whole section, also for sets and fixed questions. On a phone the points go under the question.
- One split button under each section adds a question: "Soru ekle" adds the usual one, drawn from the bank, and its arrow lists the other kinds.
- A fixed question says so under its heading, and a number question under its text.
- The first card turns the lowest points on for the whole exam, and can set them as one percentage. Every row keeps its lowest field, disabled where the row doesn't decide: 0 when they're off, the result with a percentage. The line beside "Soru ekle" says why.
- An amber badge marks a row with nothing to draw: no questions picked, only archived ones, or sets that don't fit. Everything else that's missing is said when the exam is created.

### Settings

- Only the user's own settings, never the organization's. One row each: name and explanation on the left, the control on the right.
- A choice takes effect at once. Only text that is typed has a "Kaydet" button.

### Exam screen

- The question is the largest text after the student's name.
- Scoring takes one press. The selected score is filled with `--ui-foreground`.
- Up to 11 scores get a button each, more get a slider, never a dropdown. An unscored slider shows "–", because its thumb looks the same at the lowest score.
- Moving to a question draws it. Only replacing it takes a press of its own.
- Saving is automatic and quiet: muted "Kaydediliyor…" and "Kaydedildi". Only a failure is loud, and it stays until it's resolved.
- Nothing moves when a score is saved, so the next press lands where the examiner aims.

## Text direction

The interface is Turkish and stays left to right. What people type can be Arabic, so it follows its own direction:

- **Text on its own**, like a question or a model answer: `WrittenText` in `src/client/components/page.tsx`. Arabic starts at the right edge. For a table cell, put `dir="auto"` on it.
- **Text inside a line**, like a name, a title or a question before its place: wrap it in `<bdi>`, so it can't reorder what's around it. `pnpm lint` finds the plain cases, not text built in code.
- **Names joined into a string**, as in a select's options: `joinNames` in `src/client/lib/format.ts`. A place's path always reads from the field on the left.
- **Fields** do this by themselves: `Input` and `Textarea` have `dir="auto"`.
- Align with `text-start` and `text-end`, never `text-left` or `text-right`.

## Quirks

- **Dark isn't light inverted.** In dark, raised surfaces get lighter, because shadows barely show.
- **Light is the default.** The picker on the settings page switches to dark or to the system's theme, and the browser remembers it. `public/theme.js` applies it before the first paint. Check every UI change in both themes.
- **`--ui-primary-foreground` must stay set.** ui-sdk's default is `--ui-background`, which would put dark text on the green in the dark theme.
- **The solid button's hover is overridden** with `--app-primary-hover` in `src/client/components/ui/styles.ts`. In light, ui-sdk fades it towards the background, which makes white text too hard to read.
- **Switch themes only with `color-scheme` on `:root`**, as `styles.css` does. `light-dark()` follows it, also where the build rewrites it. Don't use Tailwind's `dark:`, which follows the system.
- **No `uppercase` class.** Sentence case is the rule, and Turkish capitals go wrong easily: `i` becomes `İ`, `ı` becomes `I`.
- **Turkish text is long.** Let labels wrap, and don't give text buttons a fixed width.
- **Numbers are Turkish**: `7,5` and `%75`. Use `src/client/lib/format.ts`.
