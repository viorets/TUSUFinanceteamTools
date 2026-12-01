---
name: TUSU Finance Team Tools
description: Browser tools that turn the team's Excel, Word, PDF and Markdown files into finished outputs, without uploading them.
colors:
  morning-bg: "#f0f7fa"
  paper: "#ffffff"
  quiet-fill: "#eef5f8"
  deep-navy: "#1b4965"
  deep-navy-hover: "#24597a"
  slate-ink: "#3d5a6c"
  ci-teal-deep: "#006371"
  ci-teal-bright: "#0097b2"
  ci-cyan: "#2babc2"
  sky-accent: "#5fa8d3"
  mist-tint: "#e6f2f8"
  hairline: "#d5e3e9"
  lagoon-border: "#62b6cb"
  glass-solid: "#f4fafb"
  alert-red: "#b3261e"
  alert-tint: "#fdecee"
  sheet-green: "#1a7f45"
  today-orange: "#c25b00"
  night-bg: "#0a0f1a"
  night-surface: "#1b2124"
  night-raised: "#1f2b2e"
  night-ink: "#eef2f3"
  night-ink-2: "#a3adb1"
  night-primary: "#0b7f8f"
  night-primary-hover: "#0e93a5"
  night-primary-text: "#7fd8e5"
  night-accent: "#4cc6d9"
  night-border-strong: "#2c4a50"
  night-alert: "#ff6b6b"
typography:
  title:
    fontFamily: "Prompt, -apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Noto Sans Thai', system-ui, sans-serif"
    fontSize: "34px"
    fontWeight: 700
    lineHeight: 1.15
  headline:
    fontFamily: "Prompt, -apple-system, 'Noto Sans Thai', system-ui, sans-serif"
    fontSize: "20px"
    fontWeight: 700
    letterSpacing: "-0.01em"
  brand:
    fontFamily: "Prompt, -apple-system, 'Noto Sans Thai', system-ui, sans-serif"
    fontSize: "16.5px"
    fontWeight: 700
    lineHeight: 1.2
  body:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'SF Pro Display', 'Noto Sans Thai', 'Helvetica Neue', system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.45
    letterSpacing: "-0.01em"
  nav:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Noto Sans Thai', system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 500
  control:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Noto Sans Thai', system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 400
  label:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Noto Sans Thai', system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 400
  group:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Noto Sans Thai', system-ui, sans-serif"
    fontSize: "12.5px"
    fontWeight: 500
  badge:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Noto Sans Thai', system-ui, sans-serif"
    fontSize: "11px"
    fontWeight: 400
  output:
    fontFamily: "'LINE Seed Sans TH', 'Noto Sans Thai', Sarabun, sans-serif"
    fontSize: "14px"
    fontWeight: 400
rounded:
  swatch: "6px"
  control: "8px"
  button: "12px"
  nav-item: "14px"
  card: "16px"
  panel: "24px"
  pill: "999px"
spacing:
  sp-1: "4px"
  sp-2: "8px"
  sp-3: "12px"
  sp-4: "16px"
  sp-5: "20px"
  sp-6: "24px"
  sp-8: "32px"
  sp-12: "48px"
components:
  button-primary:
    background: "linear-gradient(100deg, {colors.ci-teal-deep}, {colors.ci-teal-bright})"
    textColor: "{colors.paper}"
    rounded: "{rounded.button}"
    height: "44px"
    typography: "{typography.control}"
  button-secondary:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.deep-navy}"
    border: "1px solid {colors.deep-navy}"
    rounded: "{rounded.button}"
    height: "40px (44px on touch)"
  nav-item:
    textColor: "{colors.deep-navy}"
    rounded: "{rounded.nav-item}"
    padding: "10px 12px"
    height: "44px"
    typography: "{typography.nav}"
  nav-item-open:
    background: "linear-gradient(100deg, {colors.ci-teal-deep}, {colors.ci-teal-bright})"
    textColor: "{colors.paper}"
    shadow: "0 6px 18px rgba(0,121,137,.32)"
  input-field:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.deep-navy}"
    border: "1px solid {colors.lagoon-border}"
    rounded: "{rounded.control}"
    fontSize: "16px"
    height: "36-42px (44px on touch)"
  ribbon-button:
    textColor: "{colors.deep-navy}"
    rounded: "{rounded.control}"
    size: "36px (44px on touch)"
  start-card:
    backgroundColor: "{colors.paper}"
    border: "1px solid {colors.hairline}"
    rounded: "{rounded.card}"
    picture: "white paper, 96px high (80px iPad, 72px phone)"
  open-card:
    border: "1.5px dashed {colors.lagoon-border}"
    rounded: "{rounded.card}"
    maxWidth: "30rem"
  progress:
    bar: "6px, {rounded.pill}, CI gradient fill on {colors.quiet-fill}"
  chip-beta:
    backgroundColor: "{colors.mist-tint}"
    textColor: "{colors.deep-navy}"
    rounded: "{rounded.pill}"
    padding: "2px 8px"
    typography: "{typography.badge}"
  document-paper:
    backgroundColor: "{colors.paper}"
---

# Design System: TUSU Finance Team Tools

## Overview

**Creative North Star: "The Glass Desk"**

The site is a desk. The frame (the Tools bar, options panels, editor toolbars, menus) is frosted glass tinted with the team's CI, resting over a calm teal backdrop. The work itself (PDF pages, Word pages, Excel grids, charts, the Markdown preview, the Start page's pictures) is solid white paper, in both light and dark mode, because that is what the output will look like in a report. The glass frames the paper; it never covers it.

The site opens on **Start**, which asks "What do you want to make?" and shows each tool as the result it gives: a small white-paper picture of a chart, a Word table, a marked PDF. Picking a result opens the tool. Everything else (Find a tool with Ctrl/⌘+K, a file dropped on Start, recent drafts) is a shortcut to the same place.

The mood is calm and precise. One strong CI action per panel, quiet everything else, the document loudest. Density is that of an office tool: ribbons, groups and compact icon buttons with a mouse; every control grows to 44px on a touch screen. Thai is first-class: Noto Sans Thai is in every interface font stack, and output files use LINE Seed Sans TH.

**Key Characteristics:**
- Frosted, CI-tinted glass for the frame; solid white paper for every document, chart and picture.
- The teal CI gradient for the one filled action and the open item; gradient text only on titles.
- Result-first navigation: the Start page, then the Tools bar (Make, Edit, Batch) and Find a tool.
- One type scale, one spacing scale, one icon set, one motion grammar across all tools.
- 44px touch targets on iPad and phones; compact controls with a mouse.

## Colors

A cool teal-and-navy palette from the TUSU Finance CI. Colour is rationed, so the documents carry the colour.

### Light (default)
- **Morning Background** (#f0f7fa) page, under the backdrop (three soft radial CI glows over #f4fafb → #e5f0f1 → #cbe2e9).
- **Paper** (#ffffff) surfaces, inputs, documents; **Quiet Fill** (#eef5f8) table heads, the desk behind documents.
- **Deep Navy** (#1b4965) text and headings; **Slate Ink** (#3d5a6c) secondary text, labels, notes.
- **CI gradient** (`linear-gradient(100deg, #006371, #0097b2)`, `--primary-fill`) every filled control: primary buttons, the open tool, selected tabs and toggles, the dialog's OK. Hover: `filter: brightness(.93)`.
- **Title gradient** (`linear-gradient(90deg, #006371, #2babc2)`, `--title-grad`) as gradient text on titles only.
- **Sky Accent** (#5fa8d3) focus rings and secondary marks; **Mist Tint** (#e6f2f8) hover and selected fills.
- **Hairline** (#d5e3e9) quiet borders; **Lagoon Border** (#62b6cb) inputs and panels that must be seen.
- **Alert Red** (#b3261e) on **Alert Tint** (#fdecee): errors, the wrong-file message, destructive actions.

### Dark (as on TUSU Finance Feedback)
- **Night Background** (#0a0f1a, four faint blue glows over #0c1220 → #0a0f1a); **Night Surface** (#1b2124) panels and inputs; **Night Raised** (#1f2b2e) quiet fills.
- **Night Ink** (#eef2f3) text; **Night Ink 2** (#a3adb1) secondary text.
- **Night Primary** (#0b7f8f, hover #0e93a5); primary used as text is **#7fd8e5**; **Night Accent** (#4cc6d9) focus rings; title gradient `#4cc6d9 → #a6e8f0`.
- Borders `rgba(140,200,210,.14)` and **#2c4a50**; **Night Alert** (#ff6b6b).
- Bars and menus that float over white paper take the dense tint `--glass-bar-tint` (rgba(20,25,28,.9–.94)), so their light text keeps 6:1 or better.

### Chart colours
Chart colour themes (in `js/themes.js`) colour charts, Gantt charts, Word tables, Format as table and the Start page's pictures. The default is **TUSU Finance CI** (#006371, #2babc2, #077989, #5f9aa3, #0097b2, #1d1d1f, #c1ff72). Gantt's today line is **#c25b00**. The Excel editor's selection is **Sheet Green** (#1a7f45), as in Excel.

### Named Rules
**The Paper Stays White Rule.** Documents, grids, charts, previews and the Start page's pictures are white (#ffffff) in every appearance mode. Dark mode darkens the desk and the glass, never the paper.

**The Values-Only Theme Rule.** A chart colour theme changes chart colours (and the Start page pictures) only. It colours the interface only when "Use for the whole site" is ticked, and then through `uiCss` at fixed lightness levels, so contrast holds.

## Typography

**Display:** Prompt 700 (Google Fonts). **Interface:** the system UI font with Noto Sans Thai (SF Pro on Apple devices, Segoe UI on Windows). **Output:** LINE Seed Sans TH (self-hosted) for charts, Gantt charts and PDF text boxes; documents keep their own fonts.

### The scale (`--fs-*` in css/themes.css)
| Token | Size | Use |
|---|---|---|
| `--fs-badge` | 11px | beta pills, ribbon group labels |
| `--fs-small` | 12px | hints, kbd keys |
| `--fs-group` | 12.5px | Tools bar group headings (Make, Edit, Batch); card notes on iPad |
| `--fs-label` | 13px | field labels, status lines, notes, card notes |
| `--fs-control` | 14px | buttons, inputs in bars, menu items |
| `--fs-nav` | 15px | Tools bar items, Start card names, open-card text |
| `--fs-body` | 16px | body text, every text field |
| `--fs-brand` | 16.5px | the site name beside the logo |
| `--fs-dialog` | 18px | notice window titles |
| `--fs-h2` | 20px | tool titles ("Chart", "Pages"), open-card titles |
| `--fs-title` | 34px | the Start page title (30px on iPad, 26px on a phone) |

Body line-height 1.45 and letter-spacing -0.01em; no extra letter-spacing on Thai. Headings use `text-wrap: balance`. Money and page numbers use `font-variant-numeric: tabular-nums`.

### Named Rules
**The 16px Input Rule.** Every text field, select and textarea is at least 16px, so iPad Safari does not zoom when it is focused.

**The One Scale Rule.** Every font size in the interface is one of the steps above. A new size is added to the scale (and here) or not used.

## Layout

**Wide screens (above 900px):** a 268px floating glass Tools bar (12px from the edges, 24px corners, scrolls inside itself), then the open tool. From the top, the bar holds:
- the logo and site name
- **Appearance**, folded, showing the chart colours in use
- **Find a tool**
- **Start**
- the tool groups Make, Edit and Batch

Every tool fits without scrolling down to 1366×768 and 1180×820.

**Tools:** an options panel (glass, 16px corners, 20px padding) beside a solid work area. Below 1280px the options stack above the work area. Editors (PDF, Excel, Word, Markdown) fill a fixed-height box. Their toolbar floats inside its top edge, and full screen makes the box fill the window (never the browser's full-screen API).

**Narrow screens (900px and below):** a 64px glass top bar with ☰, the site name and the open tool, and the Tools bar as a solid drawer from the left.

**Start page:** a title and lead with the drop strip, then three labelled rows of result cards: 3 cards ("A chart or a table"), 4 cards ("An edited document"), and 2 cards plus Recent drafts ("One result from many files"). It fits the first screen at 1440×900, 1366×768 and 1180×820; at 1100px the 4-card row becomes 2 columns, and on a phone it is 1 column.

### Spacing (`--sp-*`)
Multiples of 2px, mostly of 4px: 4, 8, 12, 16, 20, 24, 32, 48. Panels sit 12px from the edges with 18px gaps; option panels use 20px padding; the work area 24px (16px at 900px and below); control groups 12px apart; more space above a heading than below it.

## Elevation & Depth

Depth comes from material, not stacked shadows: frosted glass (blur 16px and saturate 160%; 20px and 180% in dark) with a 1px bright rim on its top edge and one soft shadow, over the fixed backdrop (painted on `body::before`, because iPad Safari ignores `background-attachment: fixed`). Paper sits flat with a light shadow. Without backdrop-filter, or when the device asks for less transparency, glass becomes solid (`--glass-solid`: #f4fafb light, #1b2124 dark).

### Shadow vocabulary
- **Glass** (`inset 0 1px 0 rgba(255,255,255,.85), 0 8px 32px rgba(0,45,55,.10), 0 1px 2px rgba(0,45,55,.06)`): every glass surface.
- **Page on desk** (`0 2px 10px rgba(0,0,0,.15)`): Word and PDF pages inside an editor.
- **Lifted paper** (`0 6px 14px rgba(0,45,55,.12)`): a Start card's picture on hover or focus.
- **Floating panel** (`0 8px 24px rgba(0,30,40,.18)`; the palette `0 24px 60px rgba(0,30,40,.28)`): progress over the desk, the palette.
- **Focus ring** (`outline: 2px solid var(--accent)`, 2px offset): every focusable control.

### Named Rules
**The One Light Rule.** Light comes from the top: the only highlight is the rim on the top edge of glass. Nothing glows, with one CI exception from TUSU Finance Feedback: the open item's `0 6px 18px var(--primary-glow)`. The logo is the paper plane beside the site name, with no tile or shadow.

## Shapes

Rounding grows with the surface: 4–6px swatches, 8px controls and fields, 12px buttons, pickers and menus, 14px Tools bar items, 16px cards, panels and documents, 24px the floating Tools bar, and full pills for chips. Borders are 1px; the open-a-file card and the drop strip are 1.5px dashed.

**Icons:** one set, drawn on a 24 grid with a 2px stroke, round caps and joins, `currentColor`, 18–20px in bars and the Tools bar (`ICON`, `BI` in js/view-tools.js, `RI` in js/ribbon.js). The 40px card icons use a 1.6px stroke. No emoji or glyphs as icons.

## Motion

Short and ease-out (`--ease-out: cubic-bezier(.2,.8,.2,1)`): hover 0.18s, panels 0.22s.
- A tool fades and rises 6px into place when opened.
- Menus, the palette, notices and progress pop in (0.16s).
- A Start card's picture lifts 2px on hover or focus.
- The drawer slides in 0.22s.
- An unknown amount of work shows a moving bar.

`prefers-reduced-motion: reduce` sets every animation and transition to 0.01ms.

## Components

### Buttons
- **Primary:** the CI gradient, white 600 text, 12px corners. One per panel. Hover `brightness(.93)`. Disabled at 45%.
- **Secondary** (`.gc-btn`): white, 1px Deep Navy border, Deep Navy text. **Quiet:** no border, Mist Tint on hover.
- **Menu buttons** show a chevron and `aria-haspopup="menu"`, so it is clear they open a menu (Download SVG, Download).

### Tools bar and Find a tool
- **Items:** 44px rows, 14px corners, a 20px line icon and a 15px label. Hover: Mist Tint. The open tool: the CI gradient, white 600 text, and the CI glow. "beta" is a Mist Tint pill.
- **Appearance:** one folded row, showing the colours in use. It opens Light, Dark or Device; Chart colours (each option 44px); and "Use for the whole site".
- **Find a tool:** a field-shaped button with Ctrl/⌘ K. It opens the palette: a solid dialog with a filter field, then Tools and Actions (real ones only). It finds English and Thai keywords, works with arrows, Enter and Esc, and gives focus back on close. In the Markdown editor's text, Ctrl/⌘+K inserts a link instead.

### Start page
- **Result cards:** white cards (16px corners, Hairline border), each with a white-paper picture of the tool's output, a 15px name and a 13px note on what goes in and what comes out. The pictures are files in `img/home/` (`pictures.json`); SVG pictures use `var(--s1..s3)` and follow the chart theme.
- **Drop strip:** 1.5px dashed Lagoon. Drop or choose a file and it opens in the right tool.
- **Recent drafts:** newest first, each with an underlined **Continue**.

### Open-a-file card (`openCard`)
- Shown before a file is open in PDF markup, the Excel editor, the Word editor, Chart from Excel and Merge PDFs.
- A 1.5px dashed card, at most 30rem wide: the icon, a gradient title, one sentence on what goes in and what comes out, the primary button (plus Try an example where there is one), the limits, then "Or drop it here, or paste with Ctrl+V" on its own line.
- A file of another type gets a red-tinted message saying which files this tool opens.

### Progress (`progress`)
Text, a 6px bar (the CI gradient on Quiet Fill) and **Cancel**, with `role="progressbar"`. In an editor it floats at the foot of the editor box, so it shows in full screen too. Cancel stops the work cleanly and says so.

### Findings list (`findingsPanel`)
For number checks, search hits and changes:
- a title and count, kind filters (Errors, To check, Notes) and a filter field
- findings grouped by page, file or sheet
- a coloured dot per kind (Alert Red, today orange, Sky Accent)
- 44px rows; a click or Enter jumps to the finding, and the arrow keys move between findings

### Ribbon (editor toolbar)
Tabs in a row; the selected tab uses the CI gradient. Under it are groups of 36px icon buttons (44px on touch) with an 11px group label. Pressing a ribbon button never takes the focus away from the document. Every colour box pairs a swatch with a HEX field.

### Inputs
White, 1px Lagoon border, 8px corners, 16px text. On touch they are 44px high, as are selects, colour boxes and fold headers. Focus: the 2px accent ring.

### Menus and notices
- **Menus:** glass, 12px corners, 40px rows with a 12px note under each label. They are placed by their real width: lined up with their button, at least 8px from the window edges, and at most 320px wide. In dark mode they use the dense tint.
- **Notices:** a dimmed page and a 20px-corner window with an 18px title. The last button takes the focus.

## Do's and Don'ts

### Do:
- **Do** keep every document, grid, chart, preview and Start picture on white paper (#ffffff) in both modes.
- **Do** use one CI-gradient primary action per panel; everything else is quiet.
- **Do** make every control at least 44×44px on a touch screen, and give it the 2px accent focus ring.
- **Do** use the shared parts (`openCard`, `progress`, `findingsPanel`, `actionMenu`, `noticeBox`) before writing new ones.
- **Do** take sizes from the type scale and gaps from the spacing scale.
- **Do** pair every colour picker with a HEX field.
- **Do** use LINE Seed Sans TH (or the chosen chart font) for text that goes into an output file.

### Don't:
- **Don't** let chart colour themes recolour the interface (unless "Use for the whole site" is ticked).
- **Don't** add glows, coloured shadows or gradient text beyond the CI exceptions: gradient text on titles only (the brand name, tool titles, card titles, the Start title), and the open item's glow.
- **Don't** use the browser's own full-screen API (Edge's scareware blocker flags it); fill the window instead.
- **Don't** set inputs smaller than 16px, or add a font size that is not on the scale.
- **Don't** add motion that ignores `prefers-reduced-motion`.
