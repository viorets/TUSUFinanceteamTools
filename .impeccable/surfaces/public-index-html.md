---
version: 1
slug: "public-index-html"
primary_target: "public/index.html"
related_targets: []
---

# Start page (Finance Team Tools)

Scope: the new start page (`#home`, shown to the right of the Tools bar) and the Tools bar additions (Start item, Find a tool box with Ctrl/⌘+K). Mode: Operate.

Audience and job: TUSU finance team members who arrive knowing roughly what they need to produce (a chart for a report, a marked PDF, a Word table). Most visits start by picking a tool (owner, 1 Dec 2026). Constraints: the Tools bar stays as it is on wide screens; the page must not feel too dense to scan; only tools that exist are shown, and planned ones are labelled "coming later"; the TUSU CI stays recognisable.

Unresolved: the start page's phone layout (to be drawn in the build); whether "Read and check numbers" becomes its own row once its tools exist.

## Direction contract

THESIS: You pick a tool by the result it gives: each choice shows a small white-paper picture of its output. It refuses the default grid of identical icon tiles.

OWN-WORLD: The TUSU CI as committed in DESIGN.md: mist gradient ground, the glass Tools bar, white cards with white-paper previews drawn in the chart theme's series colours (TUSU CI: #006371, #2babc2, #5f9aa3), Prompt headings, the title gradient on the page title only, and a dashed teal drop strip.

STORY: The visitor sees what each tool produces, picks the result, and the tool opens. They can also drop a file to open it in the right tool, or continue a recent draft.

FIRST VIEWPORT: The Tools bar on the left, with Start open and Find a tool (Ctrl K) above the list. In the main area: the title "What do you want to make?" and a one-line lead at top left, the drop strip at top right, then three labelled rows: A chart or a table (3 cards), An edited document (4), One result from many files (2 cards and the Recent drafts panel). All of it is visible at 1440×900 and at 1180×820.

FORM: "What do you want to make?" (output-led), position 4 on the ordered list; seed:2b74db2846b4b98e. Signature move: the previews are the outputs themselves in miniature, drawn in the current chart colour theme, so they change when the theme changes; on hover or focus the paper lifts by 2px.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
