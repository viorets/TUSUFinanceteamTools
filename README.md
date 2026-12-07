# TUSU Finance Team Tools

Browser-based data tools for the TUSU finance team. Turn an Excel file into a chart or a Word-ready table, or mark up a PDF. Everything runs in the browser, so nothing is uploaded to a server.

**Website:** https://tusu-finance-team-tools.web.app

## Tools

### Start page and Find a tool
- The site opens on **Start** ("What do you want to make?"). Each tool is a card showing a small picture of the result it gives, in three rows: a chart or a table, an edited document, one result from many files. The pictures follow the chart colour theme.
- **Drop a file, or choose one**, and it opens in the right tool:
  - `.pdf` → PDF markup, and several PDFs → Organise PDFs
  - `.xlsx` → Excel editor
  - `.xls` and `.csv` → Chart from Excel (the Excel editor reads `.xlsx` only)
  - `.docx` → Word editor
  - `.md` and `.txt` → Markdown editor
  - `.png`, `.jpg` and `.jpeg` → Image editor; several pictures (or pictures and PDFs) ask: **Make a receipt pack**, **Read text (OCR)** or **Mark up the first picture**
- **Recent drafts** lists drafts saved on this device by PDF markup and the Image, Word, Excel and Markdown editors. **Continue** opens an Image, Word, Excel or Markdown draft directly; for a PDF draft it asks for the same PDF again (a PDF draft keeps the marks, not the file).
- **Find a tool** (above the tool list, or Ctrl/⌘+K from anywhere) finds tools and a few actions by name, file type or job, in English or Thai: "merge", "pdf", "รวม", "chart example", "dark". Each action has its own words ("compress pdf" → Make a scanned PDF smaller, "pdf to excel" → PDF tables to Excel, "check totals" → Check the totals in a PDF). In the Markdown editor's text, Ctrl/⌘+K still inserts a link.
- The card pictures are files in `public/img/home/`, listed in `pictures.json`. To replace them, follow `handoff/codex-home-pictures.md`.
- **Appearance** at the top of the Tools bar opens light or dark, Chart colours and "Use for the whole site". It stays folded, showing the colours in use, so every tool fits in the bar on a laptop and an iPad.

### Chart from Excel
- Open an `.xlsx`, `.xls` or `.csv` file (the first row of the sheet holds the column names), or **Try an example** (a monthly budget and actual). A workbook with several sheets shows a **Sheet** list and starts on the first sheet with two or more columns, so a cover sheet is skipped; **Insert → Chart** in the Excel editor (also in its Download menu) takes the sheet on screen
- Options in three groups: **Data** (chart type, categories, values, second values drawn over the first, filter rows: one folded list per text column with how many are ticked, and a search box when it has more than 8 values), **Style** (colours, gradient, dashed grid lines) and **Text** (font, value labels, label and legend size and colour); Style and Text stay folded until opened
- **Download SVG** sits above the chart; on iPad and narrow windows the chart comes first and the options under it
- Text categories (months, weeks, names) keep the order of the rows in the file; numbers are sorted. Bar, pie and treemap sort largest first
- A file that cannot be read, an empty sheet or a one-column sheet gets a clear message; so does a filter that leaves no rows
- **Gradient fill**: bars, area fills, pie/donut slices and treemap tiles fade from their colour to a lighter tint, on screen and in the SVG (plain `fill="url(#…)"`, so PowerPoint and Canva read it)
- Filter the rows, then export the chart as **SVG**. **Download SVG** offers three builds, and remembers the last one picked:
  - **Standard**: as before, for Word, PowerPoint and the web.
  - **For Illustrator**: no clipping masks; each series is one group (`series-<name>`, with `markers-…` and `labels-…` inside); each area is one closed shape with its fill and its line together (the outline is dashed so that it shows on the top edge only), so moving a point moves both.
  - **For Canva**: no clipping masks; each series is one group, and an area keeps its fill and line as two shapes in that group.
  - Both editing builds write colours and line widths as plain attributes (`fill="#006371"`) and keep the gradient fill if it is on. They look the same as Standard.

### Excel to Word table
- **Open a file** (an Excel or CSV sheet; or drop or paste it on the start card), or **Try an example**, then pick the sheet
- Format it like Word's Table Design tab: a table style (Table Grid, Plain, Grid and List tables), the six Table Style Options (Header Row, Total Row, Banded Rows, First Column, Last Column, Banded Columns), an accent colour, font and size, numbers aligned right, fit to page width
- **Copy** the table to paste into Word, or **download** a real Word file (`.docx`): borders, fills, font and alignment come with it, the header row repeats on every page, and wide tables get a landscape page
- Wide sheets (such as Google Form responses): Word tables hold at most 63 columns and only about 15 fit a page readably, so by default a sheet that is too wide becomes one block per row (question | answer, blank answers left out); or choose to split the columns into several tables

### Appearance and chart colours
- Titles (the site name, section titles and empty-state titles) are in the CI gradient as on Feedback: `#006371` → `#2babc2`, lighter cyan in dark
- Side navigation (top): Light, Dark or Follow device for the site. Dark follows [TUSU Finance Feedback](https://tusu-budget-pitching-feedback.web.app): a deep navy page with a slight blue gradient, dark teal-grey panels, light-teal labels and cyan focus rings
- Filled controls (main buttons, the open tool, selected tabs and toggles, dialog OK buttons) use the Budget Pitching site's teal-to-cyan gradient (`#006371` → `#0097b2`) with white text, in both light and dark
- Chart colours: TUSU Finance CI (the internal deck's teals #006371, #077989, #2babc2, #5f9aa3, ice #e8f9ff; default), TUSU Finance (the team CI, Mosaic Blue #00758F), 7 team palettes (Sakura Dusk, Midnight Violet, Old Rose, Mulled Wine, Winter Dawn, Autumn Harvest, Kombu Moss) and 10 theme-factory themes, shown as colour strips; they set the default colours of the charts, Gantt chart and Word tables. **Use for the whole site** (under the colour strips) colours the interface too, every surface: page, panels, text, borders, buttons and titles take the palette's lead colour and its next colour of another hue, at fixed lightness levels so text stays readable (at least 4.5:1, checked for every palette in light and dark). The two TUSU themes keep the site's own CI. The choice is kept in this browser and painted before the page draws
- iPad and narrow windows: the ☰ button in the top bar opens the tools as a drawer; fields use 16px text so Safari does not zoom in
- Side menu, in three groups: **Make** (Chart from Excel, Word table from Excel, Gantt chart), **Edit** (PDF markup, Image editor, Word editor, Excel editor, Markdown editor), **Check** (Find in files, Compare, OCR: text from scans), **Batch** (Organise PDFs, Rename files). The menu is a floating glass panel; on iPad portrait and narrow windows it slides in as a drawer from the ☰ button in the top bar, which also shows the open tool (Esc, a tap on the dimmed page or choosing a tool closes it)
- Each editor has a **?** button beside full screen: tips and keyboard shortcuts. On a Mac (or an iPad with a keyboard) the tips and button labels show ⌘ instead of Ctrl; every shortcut works with either. Opening an Excel or Word file says in the status line what the edited copy will not keep (for example "not kept in the edited copy: 2 charts, 1 image") or what is not shown (headers and footers), read from the file itself
- **Across the tools** (roadmap Phase 7): every tool opens files the same way (**Open a file**, or **Add files** for a list), and a file of the wrong type is named with what the tool opens. A PDF, Excel or Word file that cannot be opened (not that type, or damaged) brings back the start card with what to do. Questions ("changes not saved", "open the draft?", a link address) use the site's own boxes, not the browser's. A result can go straight on to the next tool, opening there as if picked: PDF editor → Word editor or Excel editor; OCR → Word editor; Image editor → PDF editor; Organise PDFs → PDF editor; Excel editor → Chart from Excel or Word table. New files are always **Download**; **Save** writes back to the open file, and **Save draft** keeps a draft on this device
- Editors (PDF, Excel, Word, Markdown) have no side panel: the document takes the full width. Before a file is open, a card in the middle has **Open a file** (or drop a file on it), the size limit and tips; the status line sits under the document
- File tab (Excel, Word, Markdown; first tab, the editor opens on Home): **Open…**, **New** (Markdown), file name (Markdown), **Save draft** with the time it was saved, **Download** (a format menu for Excel and Markdown). The PDF editor has Open, Save draft and Download beside zoom
- Editor ribbons (Excel, Word, Markdown) wrap onto more rows instead of scrolling sideways; click the open ribbon tab again to fold the groups away. Markdown shows a Text / Preview switch on narrow screens
- Tinted glass frame: the side navigation, tool options and editor toolbars are frosted CI glass over a soft CI backdrop; documents, charts and tables stay solid white. Without blur support, or when the device asks for less transparency, the glass turns solid

### PDF editing
- Open a PDF (up to 100 MB; above 12 MB the status line warns that iPad Safari may run short of memory and saving is slow) from the card or by dropping it on the page
- **Edit text**: click a paragraph of the PDF (or a table cell line) and type over it. It opens in place with the nearest site font (the same font when the site has it), its size, line spacing and colour (taken from the page); a centred line stays centred and a right-aligned one (a signature block, a date line) keeps its right edge; the original is covered on screen. In the downloaded PDF the old words are **removed** from the page's drawing instructions (`public/js/pdf-redact.js`), and the replaced instructions are dropped from the file before it is saved, so search and copy find only the new text and the old words are not left inside the file, and the new text is written as real text with the same line breaks as on screen. Text inside form XObjects (Word headers, stamps, pages placed in pages) is removed too, through a copy of the form used by that page only; only text drawn some other way is covered, and the status line says so. While the tool is on, a caution line in the tool bar says that the text below an edit does not move; an edit that needs more room than the original gets an amber outline. Emptying an edit deletes the paragraph. **Edit / Markup** (beside the caution line): Edit keeps new text in the paragraph's own format; Markup types new text in your text colour (the toolbar's), so changes stand out on screen and in the PDF (each run keeps its own colour); the choice is kept in this browser
- **Scanned pages**: clicking a page without text reads it by OCR (once), then its lines and paragraphs edit the same way (in Sarabun); the scan under an edit is covered with the paper's colour and the new text is real text. OCR lines are tidied first: pieces of marks that detection cuts off a line are dropped, the boxes of one line share its size and baseline, and an uneven scan's lines still join into their paragraphs
- Tools: text box (Thai supported; LINE Seed Sans TH, Noto Sans Thai, Sarabun, TH Sarabun New, TH SarabunPSK, EucrosiaUPC, Times New Roman, Arial or Georgia), highlight text, draw, line, arrow, rectangle, table, stamp and sign
- **Stamp and sign**: **Add image…** (PNG or JPG), **Paste** (a picture copied from Photos, LINE or a screenshot; or Ctrl/⌘+V while Sign is chosen) or **Create…** (draw a signature, or clean up a photo of one, in the Signature Creator's box), then tap the page; the image goes there 120 pt on its longer side and is picked, so it can be dragged and resized by its corner handle like other marks. **White background see-through** (on by default, kept in this browser) fades near-white pixels, so a signature photographed on paper sits on the page like ink. Images are kept at most 800 px on their longer side. The last 12 images are kept as **recent images** in this browser only (IndexedDB `tusu-stamps`), with every signature saved in the Signature Creator (those are never dropped to make room); × removes one. In the PDF each image is embedded once, however often it is placed (pdf-lib `embedPng` / `embedJpg`)
- **Fill forms**: a PDF with form fields (AcroForm) shows each field as an input on its page: text (one line or several), tick boxes, option buttons and lists. Type in them with the Select tool; the drawing tools draw over them. The status line says how many fields the form has. Answers are kept in drafts and Undo. **Download > Marked PDF** keeps the fields working with the answers in them (Thai answers are drawn with Sarabun, and the PDF asks the viewer to redraw them with its own Thai shaping). **Download > Filled form, flattened** makes the answers part of the page: they can no longer be changed, and text answers are written as real text in Sarabun (Thai shaped as on screen; several lines wrap as in the box) (`<name> (filled).pdf`)
- Text boxes are rich text: select letters and press **B**, *I*, U, S or the highlighter (Ctrl+B / I / U, Ctrl+Shift+X); click anywhere in a box to edit there; typing `-->` gives → and `==>` gives ➜
- Highlights have their own colour (with HEX entry) and opacity, and sit behind the text (multiply), on screen and in the PDF; letters inside text boxes can be highlighted too
- Hold Shift for straight lines and squares; select a mark to move it, change its width or colour, or delete it; undo/redo with Ctrl+Z / Ctrl+Y or the icon buttons
- Zoom with Ctrl/⌘ + mouse wheel, a trackpad or finger pinch, or − / +; full screen keeps the tools on top, including Save draft and Download
- **Save draft** keeps your marks on this device (browser storage) so you can reopen the same file later
- **Download PDF** saves a marked copy (`<name> (marked).pdf`); the original file is never changed
- **Redact** (the black box in the tools): draw a box over what must go. On screen it shows see-through black with a red dashed edge. **Download PDF** asks first, then saves `<name> (redacted).pdf`: each page with a redact box becomes a picture (200 dpi) with the boxes painted solid black, so the text, form values and links under them are gone from the file, not only hidden. Those pages can no longer be searched or copied; other pages stay as they were. A page that comes out blank (iPad Safari can run out of canvas memory without an error) is drawn again smaller; if it still cannot be drawn, nothing is downloaded and the status says so. Form fields on a redacted page are removed. Not in the Image editor or Feedback
- Text boxes are written into the PDF as **real text** (`public/js/pdf-realtext.js`): searchable, copyable and sharp. Thai is shaped with each font's own rules and every glyph placed at its shaped position, so vowels and tone marks sit as on screen; ำ copies out as ำ. Fonts are embedded as subsets from `public/fonts/` (Sarabun, Noto Sans Thai, TH Sarabun New, TH SarabunPSK, LINE Seed Sans TH; bold/italic made by outline and slant where a font has no file). Times New Roman and Arial use the PDF's built-in Times and Helvetica; EucrosiaUPC and Angsana New (Windows fonts we may not host) are read from the computer in Chrome/Edge, else TH Sarabun New is used and the status line says so; **＋ beside the font menu adds a font file from this computer** (.ttf, .otf, or a .ttc collection such as Windows' `angsana.ttc`, which is split into its fonts; bold and italic files too): it is kept in this browser only (IndexedDB), shown on screen and embedded in the PDF like the site's fonts; a file of EucrosiaUPC (`upcel.ttf` from a Windows PC) makes EucrosiaUPC work in Safari too; letters a font lacks come from its fallback font (also on screen). Georgia boxes stay a picture
- Opening a PDF warns (alert window, after TUSUFinanceFeedback's) when it uses fonts the site does not have, naming the nearest font here, and when the PDF is locked by its author: such a PDF can be marked on screen, saved as a draft and converted to Word/Markdown, but a marked copy cannot be downloaded
- **Download as Word (.docx)** or **Markdown** (or **Open in Markdown editor** / **Open in Word editor**) turns the PDF's own text into a document (`public/js/pdf-text.js`): headings from text size and bold lines, paragraphs, numbered and bulleted lists, and tables. Bordered tables follow the PDF's ruling lines (cells keep their wrapped text); borderless label-and-text layouts and column layouts become tables too. Financial statements without borders keep their columns: right-aligned figures (1,245,300.50, (15,000.00), -) are told apart by where they end, dot leaders split a label from its amount, and section labels such as "สินทรัพย์หมุนเวียน" stay rows of the same table. Columns of figures are right-aligned (Markdown `---:`). Running headers, footers and page numbers are left out
- **Download as Excel (.xlsx)** (or **Open in Excel editor**) puts the PDF's tables on sheets of their own, named by page ("p3 table 1"). A cell that is a figure becomes a number with a format that shows it as written: commas, decimals, (1,234.50) as minus, % and "-" for 0 (`public/js/tables-xlsx.js`). Scanned pages are read by OCR first, as for Word
- **Check numbers** (the button beside Download) opens the Number check (`public/js/number-check.js`): in each table, a row labelled รวม, ยอดรวม, รวมทั้งสิ้น or Total is added up again from the figures above it (back to the total before it; a grand total may also be the subtotals above), and a column headed รวม or Total from the figures to its left. A total that does not add up is listed with both figures and the difference; a difference of 1 in whole numbers is marked "may be rounding". An amount in Thai words (หนึ่งพันบาทถ้วน) is compared with the figure next to it. **Copy every figure** copies each page's figures for Excel. Clicking a finding goes to its page; pages read by OCR are marked "check by eye". The text is read once per file, so Download as and the check share it
- The Word file uses the PDF's main font (e.g. TH Sarabun New) and body size, Heading 1–4, Word bullets and numbering, bold and italic, and tables with the PDF's column widths: bordered where the PDF has ruling lines, without borders where it has none, figures aligned right. Thai words are joined by zero-width spaces so Word wraps Thai lines where the browser's Thai word breaker allows (without them Word wraps only at spaces). Checked by opening the files in Microsoft Word
- PDFs printed from Chrome or Edge, and Canva PDFs, keep stacked Thai marks (ที่, ทั้ง) only as hidden "ActualText": the font maps those marks to no character. Such pages are read again with that text, so the marks come back exactly, with no OCR
- Thai is repaired on the way: legacy shifted-mark characters (U+F700–F71A), `ํา` for ำ, marks out of order, and Word's PDF-export faults (`จ ำกัด`, `ก าหนด`, bold `กิจกำร`, common words that lose ำ such as `กาไร`)
- **OCR**: scanned pages, and pages whose stored Thai is damaged by the program that made the PDF (letters and symbols inside words, as from Safari or Microsoft Forms; or common words that lost a stacked tone mark or upper vowel, such as ที for ที่ and เปด for เปิด, as in Canva's PDFs: one such word flags a page of a file made by Canva, two and at least 1% of the words flag any other page). Edit text reads such pages by OCR too. Text that a PDF draws two or three times over itself (Canva's outline and shadow effects) is read once, are read from the page image instead (`public/js/pdf-ocr.js`): OpenThai 2.2 OCR Text (iApp, v2.2.1, built on PaddleOCR PP-OCRv6 tiny models; from its runtime: a second recognizer for loopless fonts such as Kanit, Prompt and Sukhumvit Set, tone marks that float above the line in old books put back, "280,00" read as 280.00, and an old-style ๙ that was read as ๕ turned back into ๙) running in the browser with onnxruntime-web; the file never leaves the device. About 1–3 s a page; the status line names the OCR pages so names and figures can be checked. Measured about 90% of characters right on a 200-dpi scan (small tone marks are the usual misses). Each OCR line is then checked against a Thai word list (PyThaiNLP `words_th.txt`, 62,000 words, CC0; `public/models/ocr/words_th.txt`, cached with the models, `public/js/thai-check.js`): a word missing one mark is put right when exactly one real word comes of it (ผูบริหาร → ผู้บริหาร); a word one swapped letter or one extra mark away from a real word is not changed but listed in the status line to check, with its suggestion (บัญซี (บัญชี?)). On ~15,000 words of normal Thai documents this changed nothing. A misreading that is itself a real word (ซึง for ซึ้ง, ซิ for ซี) cannot be caught this way
- OCR files are served from this site: models in `public/models/ocr/openthai22/` (about 4 MB, plus 2.4 MB for `rec2.onnx` and 1.7 MB for `judge9.onnx` only when a page needs them; Apache-2.0, from [iapp/OpenThai2.2-OCR-Text-20261127](https://huggingface.co/iapp/OpenThai2.2-OCR-Text-20261127), tag v2.2.1) and the engine in `public/vendor/ort/` (onnxruntime-web 1.20.1, MIT, about 11 MB). They load the first time OCR is used and are cached for 30 days (`firebase.json`)

The editor came from [TUSUFinanceFeedback](https://github.com/viorets/TUSUFinanceFeedback); this repository is now the source of truth for the PDF, Excel and Word editors, and Feedback keeps hand copies in its `public/js/markup/`. For it, `openPdfEditor` takes `editText: false, ocr: false, maxBytes` (Edit text and OCR are off there, and their code is then never loaded), `pdf-realtext.js` has `setFontDir()`, and `ribbon.js` has `setRibbonLang(t)` for Thai ribbon labels. Apple Pencil palm rejection came back from Feedback: once a pen is used, finger touches no longer draw, and a touch during a pen stroke is ignored.

### Image editor (PNG and JPG)

- Mark up a picture (a screenshot, a phone photo, a scanned receipt) with the PDF editor's own tools: **Text box**, **Highlight** (drag a box over the picture), **Draw**, **Line**, **Arrow**, **Rectangle**, **Table** and **Sign** (stamp and sign), with colours, fonts and sizes, Undo/Redo and drafts. Open it by button, by dropping it, or by pasting a screenshot (Ctrl/⌘+V) while no picture is open; `.png/.jpg/.jpeg` dropped on the start page open here too. Two or more pictures picked or dropped here ask the same as on Start: receipt pack, OCR, or mark up the first
- The picture is not turned into a PDF: `public/js/image-page.js` (`imageDoc`) makes it a one-page document that the PDF editor draws (`openPdfEditor(root, { doc, kind: 'image' })`), 1 page unit = 0.75 pixel. Phone photos stand the right way up (EXIF orientation). A picture over 16 million pixels (iPad Safari's canvas limit) is made smaller to fit, and a notice gives both sizes
- **Download**: **PNG** (keeps transparent areas), **JPG** (white under transparent areas; a quality slider, 92% at first, kept in this browser) or **PDF** (the marked picture on one page of its size). Each is the picture at its own size with the marks drawn onto its pixels (`exportImage` in `pdf-markup.js`, beside `exportPdf`; tables use the same geometry in both, `tableParts`). The type the picture came in as is first in the menu; the name is the original name plus `-edited`. **Copy picture** puts it on the clipboard (PNG) to paste into a chat; **Share…** (where the browser can share files: iPad, iPhone, Chrome on Windows) opens the share sheet, where Save Image puts it in Photos
- A pasted screenshot is named after the time it was pasted (`Screenshot 2026-12-03 22.48.png`), not the browser's `image.png`. On a picture, Highlight is a box dragged over it (the tool says so)
- **Save draft** keeps the picture and its marks in this browser (IndexedDB `tusu-drafts`); the start page lists it and **Continue** opens it without choosing the file again
- No OCR and no Edit text here, so no OCR model loads, and the picture opens without pdf.js (pdf-lib loads only for the PDF download). HEIC photos (iPhone's own format) open where the browser can read them (Safari); elsewhere a notice says how to get a JPG

### Signature Creator
- **Draw** a signature with a finger, an Apple Pencil (its pressure changes the width) or the mouse, on a white signing line; Black or Blue ink, Thin, Medium or Thick pen, **Undo stroke**, **Clear**
- **From a photo**: open, drop or paste a photo or scan of a signature on white paper; **Remove paper** (a slider) makes the paper see-through, and the ink stays as photographed or becomes Black or Blue
- **Save to my signatures** keeps it, trimmed to the ink, as a PNG with a see-through background (at most 800 px), in this browser only (IndexedDB `tusu-stamps`). Saved signatures appear under **Sign** in the PDF and Image editors at once. **My signatures** lists them with **Download**, **Copy** (paste into Word, LINE, Canva) and **Delete**
- **Download PNG** and **Copy picture** without saving. It is a picture of a signature, not a digital (certificate) signature
- Also from **Sign → Create…** in the editors, as a box: **Save and use** keeps it and chooses it to place

### Gantt Chart Creator
- Type tasks into the table (task, group, start, end, progress, milestone), or **Open a file** (from the start card in the chart's place, by button, drop or paste; or from the sidebar) with columns Task, Start, End (optional: Group, Progress, Milestone; Thai headings work)
- **Try an example**, **Clear all** and opening a file over existing tasks happen at once; the status line then offers **Undo**, which puts the tasks back
- Gantt (one row per task) or timeline (one lane per group); days, weeks, months or quarters; English or Thai (B.E.) date labels; today line, progress and dates; gradient bars (PNG and SVG)
- Dates are typed day/month/year (dd/mm/yyyy, whatever the browser's language; a Buddhist-era year such as 2569 counts as 2026) or picked from the calendar button
- Group colours with HEX entry
- Download **PNG** (3×, white or transparent background) or **SVG** (font included); both match the preview
- Tasks are kept in this browser between visits

### Excel editing (beta)
- GridCraft-style: a ribbon (Home, Insert, Formulas, Data, View), Name Box, formula bar with coloured cell references and function help, sheet tabs and a status bar (Sum, Average, Count)
- Select ranges (drag, Shift+click, Shift+arrows), type to edit (F2 or double-click), copy and paste to and from Excel, fill handle for copies and series
- Format cells (font, size, B/I/U, colours with HEX, alignment, wrap, merge, number formats incl. ฿ and Thai B.E. dates, borders); insert and delete rows and columns (formulas follow); sort, filter, freeze panes
- Merged cells show as one cell across their range, also when the range reaches past the data (a title merged across A1:AG1). A row without a height of its own grows to fit its largest font, as in Excel (20 pt → 35 px); test file `OneDrive\TUSUtt-checks -Manual-Check\excel-merge-cells-test.xlsx`
- **Format as table**: a header row, banded rows, borders and filter buttons in any chart colour theme (written as cell formatting; not on protected sheets)
- No size limit (the grid draws only what is on screen); undo and redo
- **Save draft** keeps the edited workbook in this browser (IndexedDB); opening the same file again offers the draft
- **Download as** `.xlsx`, or the active sheet as shown: CSV UTF-8 (opens in Excel with Thai intact), tab-separated `.tsv`, Unicode text (UTF-16), JSON (header row as keys) or an HTML table. The toolbar's Download button lists the same formats, so it works in full screen
- **Print / PDF…** (File tab, **PDF or print…** in Download as, or Ctrl/⌘+P while the editor is open; `public/js/xlsx-print.js`): print **this sheet**, **all sheets** (hidden sheets left out), **chosen sheets**, or the **selected cells**; **portrait or landscape**; **fit**: actual size, all columns on one page, all rows on one page, the whole sheet on one page, or a custom scale (10–400%); paper (A4, A3, Letter, Legal), margins (Normal, Narrow, Wide) and gridlines. A live preview shows the pages and counts them per sheet. The pages are laid out by the editor as Excel does (the used range or the file's print area, columns and rows split down then over, title rows repeated, manual row breaks kept, long text running over empty cells), then **Print / Save as PDF** opens the browser's print window: choose **Save as PDF** there. The first settings come from the sheet's Page Setup in the file; the last ones used are kept until another file is opened
- Formulas calculate live (HyperFormula; TEXT() uses Excel's number formats; a number stored as text stays text, so SUM skips it, as in Excel); charts, images and pivot tables are **not** kept
- **Formulas > Check** (`public/js/xlsx-check.js`) lists, in a panel at the right: formula errors (#REF!, #DIV/0!, #N/A, #VALUE!, #NAME?); numbers stored as text (codes, IDs and phone numbers are left alone, and a column of them is one note); a formula out of line with the formulas around it (compared in R1C1 form; a total at the end of a column or row, and a corner total, are not counted); a number typed among formulas; a SUM range that stops one cell short of the figures next to it; a result saved in the file that differs from what the formula calculates (as the file was opened); hidden rows, columns and sheets; links to other workbooks; and Google Sheets functions (IMPORTRANGE, QUERY), noted once per sheet because only Google Sheets calculates them. Clicking a finding goes to its cell, on its sheet
- **Show formulas** shows each cell's formula instead of its result; **Trace** outlines the cells the selected formula reads (HyperFormula's precedents) and names any on other sheets in the status bar

### Word editing (beta)
- WordCraft-style: the document is shown in pages with a ribbon: font, size, B/I/U/S, colour, highlight (HEX), alignment, bullets and numbering, indent, line spacing, and a styles gallery (Normal, Title, Headings, Quote)
- **Modify…** (or right-click a style) changes a style's font, size, colour, bold, italic, alignment and spacing in the document's styles; ticked styles are remembered in this browser and used when that style is applied in other documents
- Tab stops are laid out as in Word (left, centre, right, dot leaders), so a table of contents shows its dotted lines and page numbers; TOC entries keep the TOC style rather than the link style
- Enter starts a new paragraph; find and replace; word count; export PDF, .txt, .md, .html; **Save draft** keeps the edited document in this browser
- **Export the tables to Excel** (Find & export > XLSX): each table of the document as it is now, edits included, on a sheet of its own; figures become numbers, as in the PDF editor's Excel download
- Insert text boxes, lines, arrows, rectangles and pen strokes on the page, saved as Word drawings; typing --> gives → and ==> gives ➜
- **Pages**: the page fits the window's width when it opens and when the window narrows (an iPad turned to portrait); the text is laid out page by page as in Word: a paragraph or table row that would cross the bottom margin moves to the next page; page breaks, "page break before" and section breaks start a new page. The pages are drawn behind the text, so typing and undo work as before. Line breaks inside a paragraph are not split across pages (the whole paragraph moves), so a page can end a little earlier than in Word
- **Headers and footers**: each page shows its section's header and footer, including a different first page and odd/even pages; PAGE, NUMPAGES, IF and = fields are worked out per page. Double-click one (or Insert > Header & footer) to type in it; the text keeps its formatting, and fields and pictures stay as they are. Typing in an empty header or footer adds one to that section
- **Page numbers** (Insert > Page numbers): footer or header, left/centre/right, format 1 2 3 · i ii iii · I II III · a b c · A B C · ๑ ๒ ๓, text before (e.g. หน้า), the total ("of N" / "จาก N"), the first number, and the page to **start** and **stop** on. They are written as Word fields (PAGE inside IF and = fields), so Word numbers the pages itself; applying again replaces them (and a footer line that held only a page number), and "No page numbers" removes them. Numbers then count the pages of the whole document (sections' own restarts are cleared)
- **New text: Edit / Markup** (Home): Edit gives typed text the format of the text before it; Markup gives it the Font colour, written into the file as that run's colour, so reviewers' changes stand out. Headers and footers always keep the file's format. Kept in this browser
- Only what changed is rewritten: a text-only edit keeps every run's formatting; old `.doc` files are not supported

### Find in files
- Add files or a whole folder (with its subfolders; Chrome and Edge use their folder picker, other browsers the folder upload), or drop them: PDF, Word (.docx), Excel (.xlsx, .xls, .csv), Markdown and text
- The files are read one at a time, with progress and Cancel, and kept in memory only while the page is open: PDF page by page (damaged Thai is put right from the PDF's own text; **Also read scans** reads scanned pages by OCR, slowly), Word paragraph by paragraph (tables included), Excel cell by cell (as shown, and the value), Markdown and text line by line
- Type a word, a phrase or a figure: Thai and Arabic digits, and figures with or without commas, match each other (1,250,000 finds 1250000 and ๑,๒๕๐,๐๐๐, but not 11,250,000). **Match case** is optional
- Matches are listed by file with the words around them, marked; the list has its own filter. Clicking a match opens the file in its editor at that page, cell (on its sheet), paragraph or line
- Several mixed files dropped on the Start page offer **Find in these files**

### Compare two versions
- Choose the older file as **Before** and the newer as **After** (or drop both: the older one becomes Before). **Swap** turns them round
- **Excel with Excel** (.xlsx, .xls, .csv): sheet by sheet, each changed cell with its old and new value and, for figures, the difference; rows added and removed are found by diffing the rows, so an inserted row does not shift the rest. **Match rows** by a key column (an account code) compares rows whatever their order. Sheets only on one side are listed
- **Text with text** (PDF, Word, Markdown and plain text, in any mix): paragraph by paragraph, side by side, with the changed words marked (Thai is split into words); a regulation's clauses (ข้อ N) are paragraphs of their own even where the PDF runs them together. Spacing, Markdown markup and Thai against Arabic digits are not changes. **Only changes in figures** hides the rest (clause numbers do not count as figures); unchanged paragraphs fold into one line each run
- **Download the changes (.xlsx)**: the list as a sheet
- Two files dropped together on the Start page offer **Compare these two**

### OCR: text from scans

- Turn scanned PDFs, phone photos and screenshots (PDF, PNG, JPG; several at once, by button, drop or paste) into text, read on this device with OpenThai 2.2 (nothing is uploaded). The Thai OCR models (about 8 MB) download the first time only
- **Pages** (a PDF: all, or a range such as 1-3, 5) and **Read every page by OCR** (off: pages that already hold good text use it, and pages with no text or damaged Thai are read by OCR; on: every page, for a PDF whose text is wrong). Pictures are always read by OCR
- Reading goes one page at a time with a progress bar and **Cancel** ("Page 3 of 12, file 2 of 4"); Cancel stops within a page and keeps the pages already read
- **Result:** each page's picture beside its text, which can be edited. Lines OCR was unsure of are shaded; words close to a real word but not changed are underlined, with the suggestion as a tooltip; the status line counts words put right by the Thai word list
- **Download:** **Text (.txt)** (paragraphs separated by a blank line, lists keep their markers, table rows as tab-separated cells that paste into Excel; `blocksToText` in `pdf-text.js`), **Word (.docx)** (with a Word font choice) or **Markdown (.md)**. Edits are in all three. **Copy all** and **Open in Markdown editor**. Several files: one file with a heading for each, or a ZIP with one file each (asked the first time, kept in this browser)
- Each page is read as a one-page document by `pdfToBlocks` (with `ocrAll` for pictures and Read every page), so paragraphs, lists and tables come out as in the PDF editor's Word download (`public/js/ocr.js`)

### Organise PDFs
(Was Merge PDFs; `#merge` still opens it.)
- **Add PDFs** (one or more, or drop them on the page); each file's pages are added at the end, as page cards with thumbnails. On iPad and narrow windows the pages come first and the file list under them
- Keep only some pages of a file (**Pages**: `1-3, 5`, `8-`); move a whole file up or down with its pages
- Choose pages, then act on them: tap or click a page to choose it (Shift: a run of pages); the bar above the pages moves them **Earlier** or **Later**, **Turn**s them a quarter, or **Remove**s them. Pages can also be dragged (the chosen ones move together). Keyboard: arrows move between pages, Space chooses, Delete removes, Ctrl/⌘ + arrows move, Ctrl/⌘ + A chooses all, Esc chooses none
- **Undo** (or Ctrl/⌘ + Z) takes back the last change, including removing a file or **Clear** (which asks first above 10 pages); a page range that cannot be read is shown under its field. Each card has the shape of its page (a landscape slide is a landscape card)
- **Download PDF** (with a progress bar and **Cancel**, as are Print and Open in PDF editor): Chrome and Edge ask where to save; other browsers download the file under the name given. Pages are copied with pdf-lib, so text stays searchable and links and fonts stay as they are
- **Open in PDF editor**: every page, in order, as one PDF in the PDF editor
- **Download these** (in the chosen-pages bar): the chosen pages, in order, as one PDF (`<name> (pages 2, 5-7).pdf`)
- **Save as: Several PDFs** splits the pages, by page ranges (`1-3, 4-10, 11-`: each part is one file) or a set number of pages each. The files come together in one ZIP, each named by its pages (`<name> (pages 11-20).pdf`). A range that cannot be read is said under its field
- **Page numbers**: style (1 2 3 · ๑ ๒ ๓ · หน้า 1 จาก 9 · หน้า ๑ จาก ๙ · Page 1 of 9 · - 1 -), where (bottom or top; left, centre or right), the first number, size, font (TH Sarabun New, Sarabun, LINE Seed Sans TH, Times New Roman, Arial) and the pages with no number (the cover). Pages left out are not counted, and split files each count from their own first page. The numbers are written as real text with the PDF editor's text writer (`public/js/pdf-pages.js`, `pdf-realtext.js`), so they can be searched and copied, Thai is shaped, and a turned page gets its number at the bottom of the page as seen
- **Make scanned pages smaller**: pages are drawn again as one JPEG each (Good 150 dpi, Smaller 120 dpi, Smallest 96 dpi). **Scanned pages only** changes only pages that have a picture and no text, so typed pages keep their text; **Every page** changes all of them, and the note under it turns red: text on those pages can no longer be selected, searched or copied. The status line says how many pages were drawn again
- **Print**: the PDF opens in a new tab (opened on the tap, so Safari allows it), to print from there
- A PDF locked by its author is added with a note; its pages are copied when the PDF allows it. Up to 100 MB of PDFs in all; above 12 MB the status line warns that saving may be slow on iPad

### Rename files
- **Add files**, **Add a folder**, or drop them on the page; nothing is uploaded. On iPad and narrow windows the preview comes first and the rules under it
- **New name** template with tokens: `{name}` (the old name), `{n}` (a number), `{date}` (the file's date), `{today}`, `{folder}`, `{ext}`; e.g. `อมธ_{date}_{n}_{name}`
- Folding sections: **Find and replace** (plain text or a pattern, match case), **Numbering** (start, step, digits, Thai digits; order as added, by name, date or size, or move files up and down), **Dates** (dd-mm-yyyy, yyyy-mm-dd or yyyymmdd; Buddhist year), **Tidy** (UPPER, lower or Title Case; single spaces; keep the file type), **Names from a list** (an Excel or CSV sheet of old name → new name; files on it take its name)
- **Presets** (under the rules) keep a set of rules in this browser; deleting one asks first
- The preview lists every file with its new name; names that clash get " (2)", " (3)"; characters that Windows or macOS do not allow become `_`; a name that is only a file type (".pdf", which would be a hidden file) is flagged; a rule that leaves a file without a name blocks the download until it is fixed
- **Download renamed (ZIP)**: renamed copies in one ZIP, in every browser; the original files are unchanged
- **Open folder to rename in place** (Chrome and Edge only): renames the files in that folder (through temporary names, so swapping two names works); **Undo renaming** puts the old names back while the page is open. Safari cannot change files on disk, so there it is the ZIP

### Receipt pack
- Receipt photos (PNG, JPG) and PDFs → one **evidence PDF** and an Excel **register**. Add them here, drop them on the page, or drop several pictures on Start and choose **Make a receipt pack**. Nothing is uploaded
- One row per receipt, in the order of the PDF: **move up / down**, **turn** a quarter turn, **remove**; a PDF with one receipt a page splits with **One receipt per page**, and **Join to receipt n** puts a receipt's pages after the one above. Drag a receipt by its grip (⋮⋮) to move it. Click a page to see it larger, and zoom in with + / −, a double-click or Ctrl/⌘ + wheel
- Each row has **Date**, **Vendor**, **Amount (฿)** and **Note**. **Read the receipts** reads each one (the PDF's own text, else OCR on this device, the right way up after turning) and suggests the **total** and the **date** with the line it came from. A total line wins over subtotal, VAT, cash, change and fee lines. Bank and app payment slips (K PLUS, ttb) work too: **จำนวน:** with the amount on the next line, or a slip's one amount standing alone; when two total lines or two dates disagree nothing is suggested and the row says why. A suggestion keeps an amber outline until it is **confirmed** or typed over
- Dates in Thai and English: 07/12/2569, 7 ธ.ค. 69, ๗ ธันวาคม ๒๕๖๙, 07 Dec 2026, 17-Nov-2026, Nov 17, 2026, 2026-12-07, 2026/12/07, and 11/17/2026 (month first only when day first cannot be a date); two-digit years 50–99 are Buddhist era. The date is kept as written and shown as a day ("= 7 Dec 2026")
- **Download**: the ZIP holds both files; or each alone. The PDF has the receipts in this order (photos on A4, turned to suit) with "Page n of N". The register (sheet "Register") has No., Date as written, Date (an Excel date), Vendor, Amount (THB, `#,##0.00`), Pages in the PDF, File, Note, Checked, and a `SUM` row. Unconfirmed suggestions are named before the download
- Limits: the vendor is typed; a turned page of a scanned PDF is read as it was scanned

### Markdown editing
- Write Markdown on the left, see the formatted page on the right (or text only / preview only); scroll stays in step
- Ribbon: paragraph and heading styles, bold, italic, strikethrough, inline code, bullets, numbering, checklists, quotes, indent, links, images, tables, code blocks, divider; find and replace
- Typing helpers: Enter continues a list (Enter on an empty item ends it), Tab / Shift+Tab indent, `-->` gives →, `==>` gives ➜; Ctrl+B / I / K
- Paste a range copied from Excel and it becomes a Markdown table (number columns aligned right); Ctrl+Shift+V pastes the plain text
- Tick a checkbox in the preview to tick the task in the text
- **Edit on the formatted page too**: type, press Enter, or use Bold, Italic, Strikethrough, Code, headings, lists, quote and link from the ribbon. After a short pause only the changed blocks become Markdown again (Turndown), so the rest of the text keeps its exact spelling; Undo works on both sides. In tables Enter stays in the cell and Tab moves to the next one; an edited table or list is rewritten in standard Markdown (`-` bullets, `| --- |` dividers)
- Click anywhere on the formatted page and the cursor in the text moves to the same place (in a table, the same cell)
- **Save draft** keeps the text in this browser by file name; **Download as** Markdown, a web page (.html), Word (.docx: headings, bold and italic, bullet and numbered lists, task items as ☐/☑, tables) or PDF (print); full screen keeps Save draft and Download in the toolbar
- **Save as…** (File tab): Chrome and Edge ask for the folder and file name; other browsers download the file and say so
- **Files in place** (Chrome and Edge on a computer; `public/js/md-files.js`): **Open…** keeps the file, and **Save** or Ctrl/⌘+S writes straight back to it. If another program changed the file after it was opened, Save asks first (save over it, or keep the file on disk). **Open folder…** lists the folder's .md and .txt files (subfolders too) at the side; they open as tabs, and a dot marks a tab with unsaved changes. Recent files and folders are listed in this browser; reopening one asks the browser for permission again. Safari and the iPad keep drafts and Download, and Ctrl/⌘+S saves a draft
- **Side panel** (View > Side panel):
  - **Outline** (`md-outline.js`): the headings; click one to go there in the text and on the page; fold a section to hide it on the page and its sub-headings in the outline (the text is not changed)
  - **Tasks** (`md-todo.js`): "7 of 12 done" in the status line (click it to open the panel); the tasks grouped by heading; tick them here; **Only open tasks**; **Move done to the bottom** of each list, as one edit that Undo takes back; `@2026-11-20` shows as due, due soon or overdue
  - **Prompt** (`md-prompt.js`): characters, words and an estimate of tokens (a rule of thumb, not a real tokenizer); a box for each `{{name}}` in the text, then **Copy filled prompt** (the text keeps its `{{names}}`); **Copy as plain text**; snippets kept in this browser, inserted at the cursor, with **Export…** and **Import…** as a JSON file to share through OneDrive
  - **Files** (Chrome and Edge): open a file or a folder, the folder's files, and the recent list
  - On 900 px and below the panel is a sheet at the bottom of the screen
- Markdown is converted by [marked](https://marked.js.org/) (GitHub-flavoured) and cleaned by [DOMPurify](https://github.com/cure53/DOMPurify) before it is shown

## Pros and cons at a glance

| Tool | Strong at | Watch for |
|---|---|---|
| Chart from Excel | Sharp SVG charts in the team colours; Thai labels embedded (LINE Seed Sans TH) | Needs a tidy table; other fonts are only named in the SVG |
| Excel to Word table | Word table styles; copy into Word or download a real .docx; wide form sheets become readable question/answer blocks | Values only, formulas become results; very wide sheets cannot stay one table |
| PDF editing | Edit the PDF's own text (old words removed, Thai shaped); Thai rich text boxes, highlights, shapes, stamps and signatures, form filling, drafts, full screen; PDF text to Word or Markdown with tables and Thai repairs | Edited text does not move the text below; on scans, OCR can misread; 100 MB limit (slow above 12 MB on iPad); OCR is slower and can miss small tone marks; slides and posters convert roughly; a lone lost tone mark that leaves a real word (เสี่ยง → เสียง) is not detected |
| Gantt Chart Creator | Quick Gantt or timeline from typed tasks or Excel; PNG/SVG match the preview | No dependencies or critical path; tasks stay in this browser |
| Excel editing (beta) | Excel-like ribbon, live formulas, no size limit, Format as table, many export formats | Charts, images and pivot tables are dropped; filtered-out rows hidden on screen only |
| Markdown editing | Fast writing with a live preview; Excel ranges paste as tables; .md, .html, Word, PDF downloads | PDF goes through the print window; images must be web addresses (no upload); the Word file keeps structure, not colours, links or images; Save as, saving back to a file and folders need Chrome or Edge on a computer; the token count is an estimate; switching tabs starts a fresh Undo history |
| Word editing (beta) | Document in its own formatting, safe text edits, custom styles, TOC with leaders; pages, headers and footers, page numbers | Pages break only between paragraphs and table rows; fields other than PAGE, NUMPAGES, IF and = show their last result; editing formatting near links or fields rebuilds the paragraph |

Everything runs in the browser and needs the internet for its libraries. Drafts, saved styles and Gantt tasks live in this browser only; clearing the site's data deletes them. The full list is in the plan doc's "Pros and cons" tab.

## Project structure

```
public/index.html                   # the app page: side navigation, each tool's markup, the PDF/Excel/Word file handling, and TOOLS (the registry that loads each tool when it is first shown)
public/js/libs.js                   # loads SheetJS, Plotly and JSZip once, when a tool first needs them
public/js/home.js                   # Start page: result cards, drop a file, recent drafts
public/js/palette.js                # Find a tool (Ctrl/⌘+K)
public/css/home.css                 # Start page, Find a tool and palette styles
public/img/home/                    # Start page card pictures and pictures.json (which file each card shows, and where it came from)
handoff/codex-home-pictures.md      # brief for making new card pictures with Codex
public/js/chart.js                  # Chart from Excel (Plotly; SVG download)
public/js/chart-svg.js              # the chart SVG for Illustrator and for Canva (forEditing)
public/js/pdf-markup.js             # PDF editor module
public/css/markup.css               # PDF editor styles
public/js/gantt.js                  # Gantt Chart Creator (layout → SVG and PNG)
public/css/gantt.css                # Gantt Chart Creator styles
public/css/batch.css                # Organise PDFs and Rename files styles
public/css/receipts.css             # Receipt pack styles
public/js/signatures.js             # kept signatures and stamps (IndexedDB tusu-stamps), paper see-through, trim to the ink, clipboard pictures
public/js/sign-create.js            # Signature Creator: the drawing and photo pad, the tool (#sign) and the box from Sign
public/css/sign.css                 # Signature Creator styles
public/js/view-tools.js             # shared parts: zoom, full screen, menus, notices, icons (ICON, BI), openCard (open-a-file card with drop and paste), progress (bar with Cancel), findingsPanel (filterable findings list); .vt-side panel styles in view-tools.css
public/css/view-tools.css           # their styles, and the HEX field
public/js/hex-color.js              # HEX entry beside every colour picker
public/js/word-table.js             # Excel to Word table with Word table styles
public/js/ribbon.js                 # ribbon (tabs + groups) for the Excel, Word and Markdown editors
public/js/gradient.js               # gradient fill for the charts (Gantt, Chart from Excel)
public/js/xlsx-core.js              # spreadsheet helpers: formats, styles, reference shifting, TEXT() fix
public/js/rich-text.js              # typed arrows and editing helpers
public/js/pdf-text.js               # PDF text to blocks (headings, lists, tables, Thai repairs), Markdown and .docx
public/js/numbers.js                # number helpers: parseNumber (Thai digits, commas, (brackets), %, -), bahtText and parseBahtText (amounts in Thai words), figuresIn
public/js/number-check.js           # Number check: totals in tables, amounts in words, every figure of a page
public/js/tables-xlsx.js            # tables to an Excel workbook, one sheet each, figures as numbers (SheetJS)
public/js/xlsx-check.js             # Excel editor's Check: formula errors, numbers as text, formulas out of line, short SUM ranges, stale results, hidden parts, links
public/js/find-files.js             # Find in files: reading PDF, Word, Excel, Markdown and text into records; the tool's page
public/js/find-core.js              # Find in files: the search (digits and commas folded, whole figures only)
public/js/compare.js                # Compare two versions: reading the two files, the side-by-side view and the changes sheet
public/js/compare-core.js           # Compare: paragraph and word differences, rows by order or by a key column (jsdiff)
public/js/pdf-ocr.js                # OCR for scanned or damaged pages (OpenThai OCR + onnxruntime-web)
public/js/pdf-realtext.js           # text boxes as real, shaped Thai text in the PDF; font faces and fallbacks
public/js/pdf-redact.js             # removes text in given areas from a page's content stream (Edit text); drops unreachable objects before save
public/fonts/                       # embeddable fonts (OFL / GPL): Sarabun, Noto Sans Thai, TH Sarabun New, TH SarabunPSK, LINE Seed Sans TH
public/models/ocr/                  # OpenThai OCR detection and Thai recognition models (ONNX)
public/vendor/ort/                  # onnxruntime-web 1.20.1 (served from this site)
public/js/themes.js                 # appearance (light/dark/device) and chart colour themes
public/css/themes.css               # interface colours for light and dark
public/js/md-edit.js                # Markdown editor (marked + DOMPurify); tabs, Save in place, the side panel
public/js/md-files.js               # Markdown editor: files and folders in place (File System Access API), recent handles
public/js/md-todo.js                # Markdown editor: tasks, due dates, Move done to the bottom; the Tasks panel
public/js/md-prompt.js              # Markdown editor: counts, token estimate, {{variables}}, plain text, snippets
public/js/md-outline.js             # Markdown editor: the Outline panel and folding
public/css/md-edit.css              # Markdown editor styles
public/js/xlsx-edit.js              # Excel editor (ExcelJS)
public/js/xlsx-print.js             # Excel editor: Print / PDF dialog, page layout and preview
public/js/xlsx-relock.js            # puts sheet protection back after saving (from TUSUFinanceFeedback)
public/js/pdf-merge.js              # Organise PDFs (pdf.js thumbnails, pdf-lib copyPages; split, Download these)
public/js/pdf-pages.js              # Organise PDFs: split plan, page numbers as real text, scans drawn again smaller
public/js/batch-rename.js           # Rename files (rules, presets, ZIP, rename in place)
public/js/receipt-pack.js           # Receipt pack (rows, OCR suggestions, evidence PDF, Excel register)
public/js/receipt-read.js           # suggested total and date from a receipt's lines (pure functions)
public/js/docx-edit.js              # Word editor (JSZip; edits word/document.xml, headers and footers; pages)
public/css/office-edit.css          # Excel and Word editor styles
public/fonts/LINESeedSansTH_Rg.ttf  # text box font (SIL Open Font License)
public/favicon.png                  # tab icon (paper plane, FINANCE-TEAM_2.png)
public/apple-touch-icon.png         # home-screen icon for iPad / iPhone
firebase.json                       # Firebase Hosting config
.firebaserc                         # Firebase project: tusu-finance-team-tools
```

**Loading:** a visit downloads the page, its styles, the small shared modules (`themes.js`, `view-tools.js`, `ribbon.js`, `libs.js`) and the code of the open tool only. Other tools load the first time they are opened, and the large libraries the first time they are used: Plotly when a chart is first drawn, SheetJS when an Excel or CSV file is first opened. On a cold visit to the chart page this is about 0.4 MB instead of 2.3 MB.

Libraries are loaded from CDNs: [SheetJS](https://sheetjs.com/) reads the Excel files, [Plotly](https://plotly.com/javascript/) draws the charts, [pdf.js](https://mozilla.github.io/pdf.js/) and [pdf-lib](https://pdf-lib.js.org/) show and write PDFs, [ExcelJS](https://github.com/exceljs/exceljs) and [JSZip](https://stuk.github.io/jszip/) edit Excel and Word files, and [HyperFormula](https://hyperformula.handsontable.com/) calculates Excel formulas (used under its GPL-3.0 licence). Fonts: LINE Seed Sans TH, plus Noto Sans Thai and Sarabun from Google Fonts. Product notes for design work: `PRODUCT.md`. The shared look (colours, type, glass, the Tools bar) is written up as the Claude Code skill **TUSU-Finance-Web-CI** in the private repo [viorets/tusu-finance-web-ci](https://github.com/viorets/tusu-finance-web-ci); keep it in step when `public/css/themes.css` changes.

## Run locally

Open `public/index.html` in a browser, or run:

```bash
firebase serve --only hosting
```

## Deploy

Every push to `main` deploys to Firebase Hosting through GitHub Actions (`.github/workflows/`). Work on a branch (such as `design-pass`) and merge into `main` only when it should go live.

Manual deploy, as a backup:

```bash
npm install -g firebase-tools
firebase login
firebase deploy --only hosting
```

## Desktop app

**Finance Team Tools** is this site as an installed app for Windows and Mac (Tauri 2, `src-tauri/`). Every tool works as on the website. On top of that:

- **Right-click a file → Open in Finance Team Tools** (`.md`, `.markdown` and `.txt` say *Edit in*). Types: `.md .markdown .txt .pdf .docx .xlsx .xls .csv .png .jpg .jpeg`. On Windows 11 the item is under *Show more options*; *Open with → Finance Team Tools* is in the short menu. On a Mac: right-click → *Open With*. Default apps do not change.
- A Markdown or text file opened this way saves straight back to itself with **Ctrl/⌘+S**.
- **Download** in any tool opens a **Save As** window, starting in the folder of the last file opened.
- Markdown *Open folder*, *Save as*, Find in files (*Add a folder*), Organise PDFs (*Save*) and Rename files (*Rename in folder*) work on Windows and Mac alike.
- Web links open in the system browser. Closing the app with unsaved changes asks first.
- The app updates itself: it checks at launch and every 6 hours, and from *Appearance → Check for updates*.

How it fits together: `src-tauri/` bundles `public/` as it is. `public/js/desktop.js` is loaded only inside the app (`window.__TAURI__`); it gives the tools the browser's File System Access API on the app's own dialogs and file commands (`src-tauri/src/lib.rs`), so the tools themselves are unchanged. The file commands accept only paths the user gave the app (a right-clicked file, a dialog choice, or a file in a chosen folder).

**Build on this PC** (one-time: rustup with the MSVC toolchain, Visual Studio Build Tools *Desktop development with C++*, `cargo install tauri-cli --version "^2" --locked`):

```bash
cargo tauri dev      # run the app from public/
cargo tauri build    # NSIS installer in src-tauri/target/release/bundle/nsis/
```

Keep the build folder out of OneDrive (it is several GB): set `CARGO_TARGET_DIR`, for example to `%LOCALAPPDATA%\ftt-target`.

**Releases** (`.github/workflows/desktop-release.yml`): every push to `main` that changes `public/` or `src-tauri/` builds Windows and Mac (universal) and publishes a GitHub Release with the installers, the signed update packages and `latest.json`. The version is the date and the run number, for example `2026.1206.3`, shown in the app as "6 Dec 2026, build 3". Installed apps find it through `latest.json` and offer **Install and restart**.

**Update signing key:** the app installs only updates signed with its key. The private key is not in the repo: it goes in the GitHub secrets `TAURI_SIGNING_PRIVATE_KEY` (the key file's contents) and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`. The public key is in `src-tauri/tauri.conf.json` (`plugins.updater.pubkey`). Keep a copy of the private key outside GitHub: if it is lost, installed apps can no longer update and everyone must reinstall by hand. Never change the identifier `app.financeteamtools`: a new identifier means a new data folder, and drafts, theme and recent files would be lost.

**Mac:** the app is not signed with an Apple Developer account yet, so the first launch needs right-click → *Open*. Updates install without that step.

**App icon:** `src-tauri/app-icon.svg` (the paper plane in white on the CI teal gradient). After changing it, render it to `app-icon.png` (1024 px) and run `cargo tauri icon app-icon.png` in `src-tauri/`.
