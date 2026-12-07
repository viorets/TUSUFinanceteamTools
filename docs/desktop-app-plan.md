# Plan: Finance Team Tools desktop app

**Status:** approved 6 Dec 2026; being built. Branch: **`desktop-app-only`**, made from `origin/main` (`d806d4f`), app
work only; the web branch (`main`) is left alone and nothing is pushed or merged without the owner's word. (The older
`desktop-app` branch has no commits and is not used. The local `main` is 34 commits behind `origin/main`.)
Progress is at the end of this file.

App name everywhere in the app, installer, window title, right-click item and Open with: **Finance Team Tools**
(not "TUSU Finance Team Tools", not "TUSU Tools"). The repo name and the website are not renamed.

## Context
The website (https://github.com/viorets/TUSUFinanceteamTools, Firebase static site in `public/`, about 25 MB) has
15+ tools: chart, Word table, Gantt, PDF markup, Image, Word, Excel and Markdown editors, Find in files, Compare, OCR,
Organise PDFs, Rename files. Goal: an installed app for Windows and Mac with **all of these tools working as on the
web**, plus right-click any supported file in Explorer/Finder to open it in the right tool. A `.md` file saves straight
back to itself (Ctrl+S). The website keeps working exactly as today.

Decisions (from the user): Tauri 2 in Rust; Windows and Mac; all web features in the app; name "Finance Team Tools".

## What the code already gives us
- `src-tauri/` bundles `../public`, so every tool is in the app with no copy of the code.
- `openFiles(files)` in `public/index.html:1226` sends File objects to the right tool by type (several PDFs go to
  Organise PDFs, two PDFs ask Merge or Compare). Right-click for every type goes through it.
- The Markdown editor's open/save uses file handles (`public/js/md-files.js`, `openHandle()` / `save()` in
  `public/js/md-edit.js:657-687`), so a path-backed handle saves back to the original file.
- Tools save output in two ways only. A WebView handles neither the same as Chrome, so both get one central shim
  and the tools stay unchanged:
  1. `<a download>` blob links: the shared `download()` at `index.html:805`, plus `chart.js:484`,
     `docx-edit.js:911` and others.
  2. File System Access pickers: `showOpenFilePicker` / `showSaveFilePicker` / `showDirectoryPicker` in `md-files.js`,
     `md-edit.js:799` (export), `pdf-merge.js:383`, `batch-rename.js:116` (rename in folder, uses `getFileHandle`
     create + `removeEntry`), `find-files.js:192`. On Mac (WKWebView) these do not exist at all.
- Question: is there any way to have function "save as" in Mac/iPad? as in App?
  **Answer (6 Dec):**
  - **Mac app: yes.** `desktop.js` replaces the browser pickers with the app's own dialogs, so *Save as*, Ctrl/⌘+S
    back to the file, *Open folder* and every Download (as a native Save As) work in the Mac app as on Windows.
  - **iPad, in Safari (the website): not as a Save As dialog.** Safari on iPad has no `showSaveFilePicker`; a
    download goes to Files › Downloads under its own name. The closest real "Save as" is the share sheet:
    `navigator.share({ files: [file] })` → **Save to Files**, where the user picks the folder and can change the name.
    Possible later step for the website: on iPad, a *Save to Files…* button beside Download that uses it.
  - **iPad as an app:** Tauri 2 can build for iOS, but installing it needs a Mac with Xcode and a paid Apple Developer
    account (TestFlight or App Store). Not in this pass.
## Approach
Work on a new branch `desktop-app` in the TUSUFinanceteamTools repo.

### 1. Rust side: `src-tauri/`
- `tauri.conf.json`: `productName: "Finance Team Tools"`, identifier `app.financeteamtools`,
  `build.frontendDist: "../public"`, `app.withGlobalTauri: true`, `app.security.csp: null` (the CDN libraries
  still load), window 1280×800 titled "Finance Team Tools", icons from `public/apple-touch-icon.png` 
- for icons, use current TUSUFinanceTeam color scheme as background and white outline the paperplane icon.
  (`cargo tauri icon`).
  - `dragDropEnabled: false` on the window. Otherwise Tauri takes dropped files and the tools' own drop zones
    (start page, PDF, Compare, Find, Rename, Sign) get nothing.
  - `useHttpsScheme: true` (Windows): the page is a secure context, so clipboard, crypto and storage behave as on
    the web, and the origin stays stable so drafts in localStorage/IndexedDB persist.
- Plugins: `single-instance` (a second right-click goes to the running window), `dialog` (native Open/Save/Folder),
  `opener` (external links in the system browser; open a file with its default app).
- Commands in `src/lib.rs`. Binary data uses raw IPC (`tauri::ipc::Response` / raw request body), not JSON arrays,
  so a 100 MB PDF stays fast:
  `read_file(path) -> bytes` + `stat(path) -> {name, size, last_modified, is_dir}`,
  `write_file(path, bytes)` (temp file in the same folder, then rename: never half-written),
  `list_dir(path) -> [{name, kind}]`, `remove(path)`, `make_dir(path)`, `take_opened_files() -> Vec<String>`.
- Safety: the file commands accept only paths the user gave the app: a right-clicked file, a dialog choice, or
  anything inside a folder picked with the folder dialog. Rust keeps that allow-list in state and refuses other paths.
- Launch paths: Windows from `std::env::args().skip(1)`; Mac from `RunEvent::Opened { urls }`. They wait in state
  until the page asks. Later ones (single-instance callback, Mac Opened while running) are emitted as `open-files`.
- `capabilities/default.json`: core, dialog, opener, and these commands, main window only.

### 2. Desktop bridge: `public/js/desktop.js` (loaded only when `window.__TAURI__` exists; the website never loads it)
1. **File System Access polyfill**: in the app, set `window.showOpenFilePicker`, `showSaveFilePicker` and
   `showDirectoryPicker`, backed by the dialog plugin. They return path handles that implement the parts the tools use:
   - `PathFileHandle`: `kind`, `name`, `path`, `getFile()` (a real `File` from `read_file`/`stat`),
     `createWritable()` (`write(string|Blob|ArrayBuffer)`, `close()` → `write_file`),
     `queryPermission` / `requestPermission` → `'granted'`, `isSameEntry`.
   - `PathDirHandle`: `values()` / `entries()`, `getFileHandle(name, {create})`, `getDirectoryHandle`,
     `removeEntry`.
   With this, Markdown open/save/folder, Markdown export, Organise PDFs save, Find in files (folder) and Rename files
   (in-folder rename) work the same on Windows and Mac. The polyfill replaces the WebView's own pickers on Windows
   too, so both platforms run one code path.
2. **Downloads → native Save As**: wrap `HTMLAnchorElement.prototype.click`. For an anchor with `download` and a
   `blob:` or `data:` href, read the blob, show the Save dialog (suggested name = `a.download`, start folder =
   folder of the last right-clicked file, else Downloads), then `write_file`. This covers every tool's Download with
   no per-tool edits.
3. **Links**: an `<a target="_blank">` to http(s), such as the Feedback site, opens in the system browser through `opener`.
4. **Print**: `window.print()` is used by Excel print (`xlsx-print.js:310`, iframe) and Word/Excel → PDF
   (`index.html:1120`). Organise PDFs print uses `window.open` (`pdf-merge.js:432`). Test all three on both platforms.
   Expected fix where they fail, desktop only: the Mac WKWebView ignores `window.print()`, so route it to a Rust
   `print` command (`webview.print()`). For the Organise PDFs print, write the PDF to a temp file and open it in the
   default PDF app (`opener`) to print from there.
5. **Clipboard**: Copy table (`word-table.js:291`), image copy/paste, signature paste and the Paste buttons
   (`docx-edit.js:655`, `xlsx-edit.js:774`) use `navigator.clipboard`. Test on both platforms. If the WebView blocks
   one, back that one call with `tauri-plugin-clipboard-manager` in the bridge.
6. **Open from the system**: `onOpenFiles(paths)` calls `take_opened_files` once, then listens to `open-files`.
   Paths that arrive within 300 ms are grouped, because a multi-select right-click on Windows starts one process per file.
   - one `.md` / `.markdown` / `.txt` → Markdown tab, `openHandle(new PathFileHandle(path))`, so Ctrl+S saves back.
   - anything else, or several files → build `File`s and call the existing `openFiles(files)`. The routing to Word,
     Excel, PDF, Image, Chart, Organise PDFs and Compare is the same as dropping on the start page.

### 3. Small page changes
- `public/index.html`: in the module script, `if (window.__TAURI__) import('./js/desktop.js').then(d => d.start({
  openFiles, showById, startTool }))`. Do this before any tool starts, so the polyfill is in place first.
- `public/js/md-edit.js`: add `openHandle` to the object `openMd()` returns.
- `public/js/md-files.js`: recent files are kept in IndexedDB, and a stored path handle loses its methods. In
  `recent()`, rebuild `{kind, name, path}` entries as path handles (`desktop.js` exports `revive`). Do the same in
  any other tool that stores handles; `batch-rename.js` and `find-files.js` do not store them.

### 4. Right-click and Open with, for every file type the tools open
Types: `.md .markdown .txt .pdf .docx .xlsx .xls .csv .png .jpg .jpeg`.
- **Windows**: NSIS installer hooks in `src-tauri/windows/hooks.nsh` (`bundle.windows.nsis.installerHooks`), per user
  (HKCU, no admin). Do not use Tauri's `fileAssociations` on Windows, because it can take over the default app for
  `.pdf`/`.png`. For each type:
  - `Software\Classes\SystemFileAssociations\.<ext>\shell\FinanceTeamTools`: `MUIVerb = "Open in Finance Team Tools"`
    (for `.md`/`.markdown`/`.txt`: "Edit in Finance Team Tools"), `Icon`, `command = "$INSTDIR\finance-team-tools.exe" "%1"`.
  - `Software\Classes\.<ext>\OpenWithProgids\FinanceTeamTools.File` and `Software\Classes\Applications\
    finance-team-tools.exe\SupportedTypes`, so the app shows in Open with and the default app stays the same.
  - `NSIS_HOOK_PREUNINSTALL` deletes all of these.
  - Windows 11 shows a classic verb under "Show more options" (Shift+F10). "Open with → Finance Team Tools" is in the
    short menu. A top-level Windows 11 item needs a signed MSIX shell extension; leave that for later.
- **Mac**: `src-tauri/tauri.macos.conf.json` (merged only on Mac) with `fileAssociations` for the same types, role
  Editor, rank Alternate, so Preview and Word stay the defaults. Finder right-click → Open With → Finance Team Tools.
  An unsigned build needs right-click → Open on first launch. Signing and notarising need a paid Apple Developer
  account; leave that for later and note it in the README.

### 5. Offline
Today pdf.js, pdf-lib, SheetJS, Plotly, JSZip, the Markdown libraries and Google Fonts load from cdnjs, jsDelivr,
cdn.plot.ly and fonts.googleapis.com (`libs.js`, `md-edit.js:18-22`, `pdf-markup.js:20-23`, `pdf-realtext.js:15`,
`xlsx-edit.js:16-17`, `xlsx-relock.js:8-9`, `index.html:26`). The app works like the website while online.
To make it work offline, download those exact pinned files into `public/vendor/` and point the imports there.
The website then serves them itself, with the same versions and the same behaviour. Do this as the last step,
in its own commit, so it can be dropped if the website should keep the CDNs.

### 6. Build and release
- One-time setup on this PC: rustup (MSVC toolchain), Visual Studio Build Tools "Desktop development with C++"
  (WebView2 158.x is already installed), `cargo install tauri-cli --version "^2"`. No package.json or Node deps are added.
- `cargo tauri dev` to run, `cargo tauri build` for the NSIS installer (expected size about 35 MB with the OCR models
  and fonts).
- `.github/workflows/desktop-release.yml`: `tauri-apps/tauri-action`, matrix `windows-latest` + `macos-latest`
  (`universal-apple-darwin`). This builds the Mac app without a Mac. The Firebase workflows are unchanged.
  When it runs and what it publishes are set out in section 7.
- `.gitignore`: `src-tauri/target/`, `src-tauri/gen/`. README: a "Desktop app" section (install, right-click, Mac first
  launch, release steps).

### 7. Updates
The app carries its own copy of `public/`. A change to the website does not reach installed apps until a new app
version is built and installed. Two parts make that automatic:

**a. Every website change builds a new app version (CI).**
- `desktop-release.yml` runs on every push to `main` that changes `public/**` or `src-tauri/**`, the same pushes that
  deploy the website to Firebase. A manual "Run workflow" button is there too.
- The version is set from the date and run number, for example `2026.12.6-3`. Nobody edits a version by hand.
  Tauri needs semver, so the real value is `2026.1206.3` (year.monthday.run); the app shows "6 Dec 2026, build 3".
- It builds Windows and Mac and publishes a **normal (not draft) GitHub Release** with the installers, update packages
  and `latest.json`, the file the apps check. The repo is public, so these downloads are public, the same as the code.
- Result: an app is at most one build (about 15 minutes) behind the website.

**b. The app updates itself (`tauri-plugin-updater` + `tauri-plugin-process`).**
- One-time: `cargo tauri signer generate` makes an update signing key pair. The private key and its password go into
  GitHub secrets (`TAURI_SIGNING_PRIVATE_KEY`, `..._PASSWORD`). The public key goes into `tauri.conf.json`. The app
  installs only updates signed with that key, so a fake download cannot replace it. Keep a backup of the private
  key outside GitHub: if it is lost, installed apps can no longer update and everyone must reinstall by hand.
- Endpoint in `tauri.conf.json`:
  `https://github.com/viorets/TUSUFinanceteamTools/releases/latest/download/latest.json`.
- When it checks: at launch, then every 6 hours while open, and from **Check for updates** in the Appearance/Tools bar
  (desktop only, beside a "Version 6 Dec 2026, build 3" line).
- What the user sees: one of the site's own boxes (`noticeBox`), "A new version of Finance Team Tools is ready",
  with **Install and restart** / **Later**. If any editor has unsaved changes, the box says so and Install waits
  until they are saved or drafted. **Later** asks again at the next launch, never during work.
- Install: download with a progress line in the status bar, verify the signature, install (Windows: NSIS passive
  mode, no admin, because the app is per user; Mac: replaces the `.app`), then relaunch.
- Offline or GitHub unreachable: the check fails silently and the app works on the installed version.
- What is kept: drafts, theme, recent files and signatures live in the app's data folder (IndexedDB/localStorage),
  which updates do not touch. **The identifier `app.financeteamtools` must never change**, because a new identifier
  means a new data folder and lost drafts.
- Mac before code signing: the first install needs right-click → Open. Updates do not, because the updater
  downloads them itself and they are not quarantined.

**Not chosen:** loading the live website inside the app instead of a bundled copy. It would always be current, but
it would stop working offline, and the live site would need access to the app's file commands (read, write,
delete on your disk). Bundled copy + signed auto-update gives the same freshness without that risk.

### Later, not in this pass
Save back to the original file for right-clicked `.docx` / `.xlsx` / `.pdf`. Until then their Download opens Save As in
that file's folder. Also Apple/Windows code signing (removes the first-launch warnings).

## Critical files
- Updates touch: `tauri.conf.json` (`plugins.updater` with public key and endpoint, `createUpdaterArtifacts: true`),
  `src/lib.rs` (updater + process plugins), `desktop.js` (check, box, install), `desktop-release.yml` (version,
  signing secrets, non-draft release)
- New: `src-tauri/{Cargo.toml, tauri.conf.json, tauri.macos.conf.json, src/main.rs, src/lib.rs,
  capabilities/default.json, windows/hooks.nsh}`, `public/js/desktop.js`, `.github/workflows/desktop-release.yml`
- Changed: `public/index.html`, `public/js/md-edit.js`, `public/js/md-files.js`, `.gitignore`, `README.md`;
  step 5 also changes the CDN import lines listed there

## Verification
Run on Windows (`cargo tauri dev`, then the installed build), and on Mac from the CI `.dmg`:
1. **Each tool, once**: open the example or a file, make a change, then Download (a native Save As appears and the
   file is right on disk): Chart (SVG, all three builds), Word table (.docx + Copy), Gantt, PDF markup (edit text, sign,
   OCR a scanned page), Image editor (+ copy image), Word editor, Excel editor (+ print), Markdown (all export formats),
   Find in files (pick a folder), Compare (two PDFs), OCR, Organise PDFs (save + print), Rename files (rename in a
   real test folder).
2. Drag files onto the start page and each tool's drop zone: they open as on the web.
3. Markdown: right-click a `.md` → Edit in Finance Team Tools, edit, Ctrl+S, and the change is on disk. Change the
   file elsewhere, then Ctrl+S: the "changed on disk" box appears. Recent files still work after a restart.
4. Right-click a `.pdf`, `.docx`, `.xlsx`, `.csv`, `.png` → each opens in its tool. Select 3 PDFs → Open: they go
   to Organise PDFs. 2 PDFs: the Merge/Compare question. With the app already open, a right-click opens in the same
   window.
5. Default apps are unchanged: a `.pdf` still opens in the usual PDF viewer on double-click.
6. Drafts and theme survive closing and reopening the app. The Feedback link opens in the system browser.
7. Uninstall: the right-click items and Open with entries are gone.
8. Updates: install build N, push a small change to `main`, and wait for build N+1 to publish. Start the app: the
   update box appears. With a Markdown file unsaved, Install waits. After Install, the app relaunches on N+1 with
   drafts and theme intact. Wi-Fi off at launch: no error and the app opens normally. A `latest.json` with a bad
   signature: refused.
9. Website regression: serve `public/` (`firebase serve`) in Chrome and Safari. Every tool behaves as before, and
   `desktop.js` is never requested (Network tab). After step 5: the site works with no requests to the CDNs, and
   the app works with Wi-Fi off.
10. Run Impeccable and /antislop-layoutmobile
/antislop-ui
/antislop-code
/antislop-human to improve app's visual


## Progress

| Step | Status | Notes |
|---|---|---|
| Toolchain on this PC | done 6 Dec | VS 2022 Build Tools (C++), rustup stable MSVC (cargo 1.100.1), tauri-cli 2. Build output goes to `%LOCALAPPDATA%\ftt-target` (`CARGO_TARGET_DIR`), not OneDrive |
| 1. `src-tauri/` | done, builds | `Cargo.toml`, `tauri.conf.json`, `tauri.macos.conf.json`, `src/lib.rs` (file commands with the allow-list, kept in `access.json` so Recent files work after a restart; dialogs; open in browser / default app; Mac print window), `capabilities/default.json`, `windows/hooks.nsh` |
| Icon | done | `src-tauri/app-icon.svg`: the paper plane redrawn as a white outline on the CI gradient (`#006371` → `#0097b2`); `app-icon.png` 1024 px; `icons/` from `cargo tauri icon` |
| 2. `public/js/desktop.js` | done, tested | pickers polyfill, Download → Save As, links, `window.open` stand-in for Organise PDFs print, Mac print, open from the system (300 ms grouping), close with unsaved changes, updates + "Check for updates" in Appearance |
| 3. Page changes | done | `index.html` (load `desktop.js` before any tool; `start()` at the end; `anyDirty`), `md-edit.js` (`openHandle` returned), `md-files.js` (recent handles revived), `public/desktop/print.html` (Mac print window) |
| 4. Right-click / Open with | Windows done | Windows: NSIS hooks, HKCU; installed and checked in the registry for all 11 types. Mac: `fileAssociations`, rank Alternate (check on the first CI `.dmg`) |
| 5. Offline (vendor the CDN files) | done | own commit; `public/vendor/` (about 6.5 MB more, list in `vendor/README.txt`); pdf-markup and pdf-realtext fall back to the CDN for the Feedback site. The Markdown editor's exported .html still links Google Fonts, so the file keeps its fonts elsewhere |
| 6. Release workflow | written | `.github/workflows/desktop-release.yml`: push to `main` (when merged) or *Run workflow* on any branch |
| 7. Updates | key made | key pair made 6 Dec (remade with a password at 18:38), private key in `%USERPROFILE%\.tauri\finance-team-tools.key` (password-protected, password saved in Edge; not in the repo or OneDrive), public key in `tauri.conf.json`. Owner: add the GitHub secrets and back up the key |
| Verification | see below | |

### Verification (6 Dec 2026, Windows 11)
Automated, on the debug build and on the installed release build (WebView2 driven through its debugging port):
- the bridge loads; "Finance Team Tools … Check for updates" is in Appearance
- a `.md` given on the command line opens in the Markdown editor; Ctrl+S writes it back to disk
- paths the user did not give are refused (read `C:\Windows\win.ini`; write into another folder)
- clipboard text reaches Windows
- a second launch with a PDF opens it in the same window, in PDF markup
- `window.open('')` gives the print stand-in; no page errors
- after step 5: SheetJS, Plotly, jsdiff, JSZip, pdf.js (and its worker), pdf-lib, fontkit, ExcelJS, HyperFormula,
  marked, DOMPurify, Turndown and the three Google fonts all load from the app, with no request to any outside host
- installer: `Finance Team Tools_2026.1206.0_x64-setup.exe`, 13.5 MB, signed update package (`.sig`); installs per
  user with no admin prompt; right-click entries in HKCU for all 11 types

Still to check by hand (native dialogs cannot be driven by the test):
- Save As from a Download in each tool, Open file / Open folder pickers, Recent files after a restart
- Print from PDF markup, Organise PDFs, Word and Excel editors
- Explorer right-click on each type, and Open with
- Mac: the first `.dmg` from CI (right-click → Open on first launch), Finder Open With, Save As, print
- An update end to end: needs two releases from CI

### Final passes (6 Dec 2026)
- Impeccable audit of the app's own UI (status message, Version row, update and close notices, Mac print window):
  Version row now uses the panel's label style ("Version", then "6 Dec 2026, build 3"); the status message uses the
  floating-panel shadow token; the updater's raw error ("Could not fetch a valid release JSON…") is replaced by a
  plain message, and a failed install has its own. Detector findings on the rest of the site (brand gradient title,
  CI gradient buttons, 4.0:1 on the PDF tool's active button) are outside this work and left as they are.
- antislop-code: decorative `// ---------- x ----------` banners removed from `desktop.js` and `lib.rs`.
- antislop-ui: save and print errors now say what to do next.
- antislop-layoutmobile: Version row checked at a 380 px window (fits the drawer, no sideways scroll, 44 px button).
- antislop-human: text contrast passes AA in light and dark (6.7:1 and up). Site-wide, not changed here: the focus
  ring `#5fa8d3` is 2.6:1 on white and the `.find-btn` border is 2.3:1 (light) and 1.7:1 (dark), under the 3:1 bar.
