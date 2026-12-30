---
version: 1
slug: "src-client-routes-authed-index-tsx"
primary_target: "src/client/routes/_authed/index.tsx"
related_targets: ["src/client/routes/_authed.tsx"]
---

# Main page ("Sınav yap")

- **Scope:** `/` and the shared header. Other pages inherit the header and color and keep their layouts.
- **Mode:** operate
- **Audience and job:** An examiner stays with one exam and calls a class one by one: start the next student, skip one who isn't there, resume, pick another. Admins also see how far each exam is.
- **Constraints:** Examiners see only attempts they ran, so counts must say whose they are. Works on laptop, tablet and phone. The student may see the screen: no results of others on it.
- **Student number:** Shown beside the class, because two students can have the same name.

## Direction contract

- **THESIS:** The page answers one question, "who is next?", and refuses the form with two dropdowns.
- **OWN-WORLD:** White panels on a faintly green off-white, one deep teal green on the main button, the active menu item and tab, and progress bars. Inter throughout.
- **STORY:** The examiner sees the next name, starts, comes back, and the next name is already there.
- **FIRST VIEWPORT:** White top bar with the menu. Left: a panel with the next student's name at 36px and a full-width "Sınavı başlat", exam progress under it. Right: the class in tabs (waiting, in progress, finished) with a search box and one action per row.
- **FORM:** seed:022465a99e9d3728, category standard, then "Side by side, quiet" chosen by the user over three rounds.
- **FINISH:** "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"
