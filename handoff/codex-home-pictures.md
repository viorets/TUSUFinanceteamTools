# Handoff to Codex: pictures for the Start page cards

You are making nine small pictures for the Start page of Finance Team Tools, a set of browser tools for a student union's finance team (Thammasat University Student Union, TUSU). Read this whole file before you start. Change only the files listed under "Files you may change".

## Where the pictures go

The Start page asks "What do you want to make?" and shows nine cards, one per tool. The top of each card is a small white "paper" area that shows **the result the tool gives**: the thing the user walks away with. It does not show the tool's own screen. Under the picture are the tool's name and one line of text, so the picture never needs words.

The paper area is always white (#ffffff), in both the site's light and dark modes. The picture is fitted inside it and kept centred, at most 88% of the width and 84% of the height:

| Screen | Paper area (CSS px) |
|---|---|
| PC 1440×900, three cards in a row | about 330 × 96 |
| PC 1440×900, four cards in a row | about 245 × 96 |
| iPad 1180×820 | about 190–260 × 80 |
| Phone 390 wide | about 340 × 72 |

So design for a **wide strip, about 5:2** (for example a 500×200 canvas), and check that it still reads at about 200×80.

## The nine pictures

| id (file name) | The card | What the picture shows |
|---|---|---|
| `chart` | Chart (SVG): from an Excel or CSV sheet, for Word, Illustrator, Canva | A finished chart, like the one the tool exports: an area chart with two series (a budget and an actual), on a light grid. |
| `table` | Word table: from an Excel sheet, .docx or copy into Word | A formatted table as it looks in Word: a coloured header row, banded rows, thin borders. |
| `gantt` | Gantt chart: from tasks you type, or a sheet, PNG or SVG | A Gantt chart: three to five task bars across time, with a dashed "today" line. |
| `pdf` | Marked-up PDF: text boxes, highlights, edit text | A document page with marks on it: a yellow highlight over a line, a small boxed note, a pen stroke or arrow. |
| `docx` | Word document: edit a .docx in its own layout | A Word page: a heading, paragraphs and perhaps a small table, looking like a neat document. |
| `xlsx` | Excel workbook: cells and live formulas | A spreadsheet grid with one selected cell (green outline, as in Excel) and a total row. |
| `md` | Text and to-do lists: Markdown → .md, Word, PDF | A note page with a heading and a checklist: some boxes ticked, some not. |
| `merge` | One PDF: merge, order and turn pages | Two or three PDF pages coming together into one document. |
| `rename` | Renamed files: by rules or a name list, ZIP | A short list of file names changing from messy names (scan_0412.pdf) into tidy numbered names. Small file names are the one place text is welcome; Thai names are good, for example `01 งบประมาณ.pdf`. |

## Look and style

- **One family.** All nine must look like one set: the same drawing style, line weight, corner radius and level of detail. Flat and clean, like a good icon set drawn at a larger size.
- **Colours.** The team's colours are teal: `#006371` (main), `#2babc2` (bright), `#5f9aa3` (soft). Neutral lines `#cbd5e1`, dark ink `#1b4965`, paper `#ffffff`. Excel's green `#1a7f45` only for the selected cell, and highlighter yellow `#f5d64c` only for the PDF highlight. Use nothing else.
- **No:** people, hands, faces, mascots, logos or brand marks (no Microsoft, Adobe or Google logos), 3D, glow, drop shadows, gradient meshes, sparkles, lorem ipsum, or long text.
- The picture must be readable on white at about 200×80 px. Avoid detail thinner than 1 px at that size.

## Format (pick one per picture; SVG is preferred)

**SVG (preferred).** Hand-written or generated vector, under 20 KB each. Use a `viewBox` (for example `0 0 500 200`) and `width`/`height` attributes. Do not use scripts, external links, embedded images or embedded fonts. Write the theme colours as CSS with a fallback, so they follow the site's chart colour theme:

```svg
<rect … style="fill:var(--s1,#006371)"/>      <!-- main colour -->
<path … style="fill:none;stroke:var(--s2,#2babc2)"/>  <!-- second colour -->
… var(--s3,#5f9aa3) …                          <!-- third colour -->
```

Neutrals (`#cbd5e1`, `#1b4965`, `#fff`, the yellow and the green) are plain attributes. The site places SVG pictures inline and removes `<script>`, `<foreignObject>` and `on…` attributes, so do not rely on them.

**PNG or WebP (only if a picture really needs it).** 1000×400 px, a white or transparent background, under 80 KB. A raster picture keeps its own colours, so it will not follow the chart colour theme. Say so in your summary.

## Files you may change

- `public/img/home/<id>.svg`: replace these nine files (same names), or add a new file for an id (for example `chart.webp`).
- `public/img/home/pictures.json`: for every picture you made, set `"file"` to its file name and record where it came from:

```json
"chart": { "file": "chart.svg", "source": "Codex (<model name>), <date>", "prompt": "<the exact prompt or instructions you used>" }
```

Do **not** change any HTML, CSS or JavaScript. `js/home.js` already reads `pictures.json` and shows each file.

## Check before you finish

1. Every SVG is well-formed XML (for example open it in a browser on its own; it should show the fallback teal colours).
2. Serve the site from the `public` folder (for example `npx http-server public -p 5173 -c-1`, or `python -m http.server 5173` run inside `public`) and open `http://localhost:5173/`. The Start page opens.
3. Look at the page at about 1440×900, 1180×820 and 390 wide, in Light and Dark (Appearance, top left). All nine pictures show, are centred, and nothing is cut off.
4. Change **Chart colours** (top left) to another palette: the SVG pictures change colour with it.
5. The browser console shows no errors.

## Hand back

Work on a new branch named `home-pictures` (never on `main`: a push to `main` publishes the live site). Commit with a short message, and do not push unless you are asked to. Then reply with:

- the list of files changed, and for each picture whether it is SVG or raster;
- a screenshot of the Start page at 1440×900 in Light;
- anything you could not do.
