//! Finance Team Tools: the website in `public/` as a desktop app.
//!
//! The page talks to the disk only through the commands below (desktop.js turns them into the browser's File System
//! Access API, so the tools are unchanged). Every command accepts only paths the user gave the app: a file opened from
//! Explorer or Finder, a file or folder chosen in one of the app's dialogs, or anything inside such a folder. That
//! list is kept in `access.json` in the app's data folder, so Recent files still open after a restart.

use serde::{Deserialize, Serialize};
use std::{
    collections::HashMap,
    fs,
    io::Write,
    path::{Component, Path, PathBuf},
    sync::Mutex,
    time::UNIX_EPOCH,
};
use tauri::{
    ipc::{InvokeBody, Request, Response},
    AppHandle, Emitter, Manager, State, WebviewUrl, WebviewWindowBuilder,
};
use tauri_plugin_dialog::{DialogExt, FilePath};
use tauri_plugin_opener::OpenerExt;

/// How many granted files and folders are remembered (oldest dropped first).
const MAX_FILES: usize = 400;
const MAX_DIRS: usize = 60;

#[derive(Default, Serialize, Deserialize)]
struct Access {
    files: Vec<PathBuf>,
    dirs: Vec<PathBuf>,
}

#[derive(Default)]
struct Opened {
    /// Files opened from the system before the page asked for them.
    waiting: Vec<String>,
    /// The page has asked once; later files go to it as the `open-files` event.
    taken: bool,
}

#[derive(Default)]
struct AppState {
    access: Mutex<Access>,
    access_file: Mutex<Option<PathBuf>>,
    opened: Mutex<Opened>,
    /// HTML waiting for a print window (Mac), by window label.
    print_html: Mutex<HashMap<String, String>>,
}

type Res<T> = Result<T, String>;
fn err(e: impl std::fmt::Display) -> String {
    e.to_string()
}

// ---------- paths and the allow-list ----------

/// An absolute path with no `..`, resolved to its real location. A file that does not exist yet (Save As, a new file
/// in a granted folder) resolves through its folder.
fn norm(p: &Path) -> Res<PathBuf> {
    if !p.is_absolute() || p.components().any(|c| matches!(c, Component::ParentDir)) {
        return Err(format!("Not a path this app can use: {}", p.display()));
    }
    if let Ok(c) = fs::canonicalize(p) {
        return Ok(c);
    }
    match (p.parent(), p.file_name()) {
        (Some(d), Some(n)) => fs::canonicalize(d).map(|d| d.join(n)).map_err(err),
        _ => Err(format!("Not a path this app can use: {}", p.display())),
    }
}

fn is_allowed(a: &Access, p: &Path) -> bool {
    a.files.iter().any(|f| f == p) || a.dirs.iter().any(|d| p.starts_with(d))
}

/// The resolved path when the user has given it to the app; an error otherwise.
fn checked(state: &AppState, path: &str) -> Res<PathBuf> {
    let p = norm(Path::new(path))?;
    if is_allowed(&state.access.lock().unwrap(), &p) {
        Ok(p)
    } else {
        Err(format!("Finance Team Tools was not given {path}. Open it from the app or with right-click first."))
    }
}

fn grant(state: &AppState, path: &Path, dir: bool) {
    let Ok(p) = norm(path) else { return };
    let mut a = state.access.lock().unwrap();
    let list = if dir { &mut a.dirs } else { &mut a.files };
    list.retain(|x| x != &p);
    list.push(p);
    let max = if dir { MAX_DIRS } else { MAX_FILES };
    if list.len() > max {
        let extra = list.len() - max;
        list.drain(..extra);
    }
}

fn save_access(state: &AppState) {
    let Some(file) = state.access_file.lock().unwrap().clone() else { return };
    let json = serde_json::to_vec(&*state.access.lock().unwrap()).unwrap_or_default();
    if let Some(dir) = file.parent() {
        let _ = fs::create_dir_all(dir);
    }
    let _ = write_atomic(&file, &json);
}

fn path_string(p: &Path) -> String {
    p.to_string_lossy().into_owned()
}

/// Writes to a temporary file in the same folder, then renames it over the target: a file is never half-written.
fn write_atomic(path: &Path, bytes: &[u8]) -> std::io::Result<()> {
    let dir = path.parent().ok_or_else(|| std::io::Error::other("no folder"))?;
    let name = path.file_name().ok_or_else(|| std::io::Error::other("no file name"))?;
    let tmp = dir.join(format!(".{}.ftt-saving", name.to_string_lossy()));
    let result = (|| {
        let mut f = fs::File::create(&tmp)?;
        f.write_all(bytes)?;
        f.sync_all()?;
        drop(f);
        fs::rename(&tmp, path)
    })();
    if result.is_err() {
        let _ = fs::remove_file(&tmp);
    }
    result
}

// ---------- raw request helpers (file bytes travel as raw IPC, not JSON) ----------

fn percent_decode(s: &str) -> Res<String> {
    let b = s.as_bytes();
    let mut out = Vec::with_capacity(b.len());
    let mut i = 0;
    while i < b.len() {
        if b[i] == b'%' && i + 2 < b.len() {
            let hex = std::str::from_utf8(&b[i + 1..i + 3]).ok().and_then(|h| u8::from_str_radix(h, 16).ok());
            if let Some(v) = hex {
                out.push(v);
                i += 3;
                continue;
            }
        }
        out.push(b[i]);
        i += 1;
    }
    String::from_utf8(out).map_err(err)
}

fn header(req: &Request<'_>, name: &str) -> Res<String> {
    let v = req.headers().get(name).ok_or_else(|| format!("missing {name}"))?;
    percent_decode(v.to_str().map_err(err)?)
}

fn body_bytes(req: &Request<'_>) -> Res<Vec<u8>> {
    match req.body() {
        InvokeBody::Raw(b) => Ok(b.clone()),
        InvokeBody::Json(serde_json::Value::Array(a)) => a
            .iter()
            .map(|v| v.as_u64().map(|n| n as u8).ok_or_else(|| "bad file data".to_string()))
            .collect(),
        _ => Err("No file data was sent.".into()),
    }
}

// ---------- files from the system (right-click, Open with, Finder) ----------

/// Grants and hands over files opened from the system: to the page if it is ready, else kept until it asks.
fn hand_over(app: &AppHandle, paths: Vec<PathBuf>) {
    let state = app.state::<AppState>();
    let files: Vec<PathBuf> = paths.into_iter().filter(|p| p.is_file()).collect();
    if files.is_empty() {
        return;
    }
    for p in &files {
        grant(&state, p, false);
    }
    save_access(&state);
    let list: Vec<String> = files.iter().map(|p| path_string(p)).collect();
    let mut o = state.opened.lock().unwrap();
    if o.taken {
        drop(o);
        let _ = app.emit("open-files", list);
    } else {
        o.waiting.extend(list);
    }
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.unminimize();
        let _ = w.set_focus();
    }
}

#[tauri::command]
fn take_opened_files(state: State<'_, AppState>) -> Vec<String> {
    let mut o = state.opened.lock().unwrap();
    o.taken = true;
    std::mem::take(&mut o.waiting)
}

// ---------- file commands ----------

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct Stat {
    name: String,
    size: u64,
    last_modified: f64,
    is_dir: bool,
}

#[tauri::command]
fn stat(path: String, state: State<'_, AppState>) -> Res<Stat> {
    let p = checked(&state, &path)?;
    let m = fs::metadata(&p).map_err(err)?;
    let last_modified = m
        .modified()
        .ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_millis() as f64)
        .unwrap_or(0.0);
    let name = Path::new(&path).file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
    Ok(Stat { name, size: m.len(), last_modified, is_dir: m.is_dir() })
}

#[tauri::command]
async fn read_file(path: String, state: State<'_, AppState>) -> Res<Response> {
    let p = checked(&state, &path)?;
    let bytes = fs::read(&p).map_err(err)?;
    Ok(Response::new(bytes))
}

/// Body: the file's bytes. Header `x-path`: the target, percent-encoded.
#[tauri::command]
async fn write_file(request: Request<'_>, state: State<'_, AppState>) -> Res<()> {
    let path = header(&request, "x-path")?;
    let p = checked(&state, &path)?;
    let bytes = body_bytes(&request)?;
    write_atomic(&p, &bytes).map_err(err)
}

#[derive(Serialize)]
struct Entry {
    name: String,
    kind: &'static str,
}

#[tauri::command]
async fn list_dir(path: String, state: State<'_, AppState>) -> Res<Vec<Entry>> {
    let p = checked(&state, &path)?;
    let mut out = Vec::new();
    for e in fs::read_dir(&p).map_err(err)? {
        let Ok(e) = e else { continue };
        let is_dir = fs::metadata(e.path()).map(|m| m.is_dir()).unwrap_or(false);
        out.push(Entry { name: e.file_name().to_string_lossy().into_owned(), kind: if is_dir { "directory" } else { "file" } });
    }
    Ok(out)
}

#[tauri::command]
fn remove(path: String, state: State<'_, AppState>) -> Res<()> {
    let p = checked(&state, &path)?;
    if p.is_dir() {
        fs::remove_dir(&p).map_err(err) // empty folders only
    } else {
        fs::remove_file(&p).map_err(err)
    }
}

#[tauri::command]
fn make_dir(path: String, state: State<'_, AppState>) -> Res<()> {
    let p = checked(&state, &path)?;
    fs::create_dir_all(&p).map_err(err)
}

/// Renames a file in place; never over another file.
#[tauri::command]
fn rename(from: String, to: String, state: State<'_, AppState>) -> Res<()> {
    let a = checked(&state, &from)?;
    let b = checked(&state, &to)?;
    if b.exists() && !a.eq(&b) {
        // On Windows and Mac a change of letter case only is the same file.
        let same_file = fs::canonicalize(&b).map(|c| c == a).unwrap_or(false);
        if !same_file {
            return Err(format!("{} is already there.", Path::new(&to).file_name().unwrap_or_default().to_string_lossy()));
        }
    }
    fs::rename(&a, &b).map_err(err)
}

// ---------- dialogs (they grant what the user picks) ----------

#[derive(Deserialize)]
struct Filter {
    name: String,
    extensions: Vec<String>,
}

fn dialog(app: &AppHandle, filters: &[Filter], title: Option<String>) -> tauri_plugin_dialog::FileDialogBuilder<tauri::Wry> {
    let mut d = app.dialog().file();
    if let Some(w) = app.get_webview_window("main") {
        d = d.set_parent(&w);
    }
    if let Some(t) = title {
        d = d.set_title(t);
    }
    for f in filters {
        let exts: Vec<&str> = f.extensions.iter().map(String::as_str).collect();
        if !exts.is_empty() {
            d = d.add_filter(&f.name, &exts);
        }
    }
    d
}

fn into_paths(v: Vec<FilePath>) -> Vec<PathBuf> {
    v.into_iter().filter_map(|p| p.into_path().ok()).collect()
}

async fn wait<T: Send + 'static>(rx: std::sync::mpsc::Receiver<T>) -> Option<T> {
    tauri::async_runtime::spawn_blocking(move || rx.recv().ok()).await.ok().flatten()
}

#[tauri::command]
async fn pick_open(app: AppHandle, state: State<'_, AppState>, multiple: bool, filters: Vec<Filter>) -> Res<Vec<String>> {
    let (tx, rx) = std::sync::mpsc::channel();
    let d = dialog(&app, &filters, None);
    if multiple {
        d.pick_files(move |p| {
            let _ = tx.send(p.map(into_paths).unwrap_or_default());
        });
    } else {
        d.pick_file(move |p| {
            let _ = tx.send(p.map(|p| into_paths(vec![p])).unwrap_or_default());
        });
    }
    let paths = wait(rx).await.unwrap_or_default();
    for p in &paths {
        grant(&state, p, false);
    }
    save_access(&state);
    Ok(paths.iter().map(|p| path_string(p)).collect())
}

#[tauri::command]
async fn pick_folder(app: AppHandle, state: State<'_, AppState>) -> Res<Option<String>> {
    let (tx, rx) = std::sync::mpsc::channel();
    dialog(&app, &[], None).pick_folder(move |p| {
        let _ = tx.send(p.and_then(|p| p.into_path().ok()));
    });
    let Some(p) = wait(rx).await.flatten() else { return Ok(None) };
    grant(&state, &p, true);
    save_access(&state);
    Ok(Some(path_string(&p)))
}

/// Save As: `name` is the suggested file name, `dir` the folder it opens in.
#[tauri::command]
async fn pick_save(app: AppHandle, state: State<'_, AppState>, name: String, filters: Vec<Filter>, dir: Option<String>) -> Res<Option<String>> {
    let (tx, rx) = std::sync::mpsc::channel();
    let mut d = dialog(&app, &filters, None);
    if !name.is_empty() {
        d = d.set_file_name(name);
    }
    if let Some(dir) = dir.map(PathBuf::from).filter(|d| d.is_dir()) {
        d = d.set_directory(dir);
    } else if let Ok(dl) = app.path().download_dir() {
        d = d.set_directory(dl);
    }
    d.save_file(move |p| {
        let _ = tx.send(p.and_then(|p| p.into_path().ok()));
    });
    let Some(p) = wait(rx).await.flatten() else { return Ok(None) };
    grant(&state, &p, false);
    save_access(&state);
    Ok(Some(path_string(&p)))
}

// ---------- the system browser, default apps, print ----------

#[tauri::command]
fn open_external(app: AppHandle, url: String) -> Res<()> {
    let lower = url.to_ascii_lowercase();
    if !(lower.starts_with("https://") || lower.starts_with("http://") || lower.starts_with("mailto:")) {
        return Err("Only web and email links open outside the app.".into());
    }
    app.opener().open_url(url, None::<&str>).map_err(err)
}

/// Body: a file made by a tool (a PDF to print). Header `x-name`: its name. Written to the temp folder and opened in
/// the default app for that type, where it can be printed.
#[tauri::command]
async fn open_temp(app: AppHandle, request: Request<'_>) -> Res<()> {
    let name: String = header(&request, "x-name")?
        .chars()
        .map(|c| if "\\/:*?\"<>|".contains(c) || c.is_control() { '_' } else { c })
        .collect();
    let bytes = body_bytes(&request)?;
    let dir = std::env::temp_dir().join("Finance Team Tools");
    fs::create_dir_all(&dir).map_err(err)?;
    let path = dir.join(if name.trim().is_empty() { "file".to_string() } else { name });
    fs::write(&path, bytes).map_err(err)?;
    app.opener().open_path(path_string(&path), None::<&str>).map_err(err)
}

/// Mac: WKWebView ignores print() in a page, so the page to print opens in its own window, which prints itself.
#[tauri::command]
async fn print_html(app: AppHandle, state: State<'_, AppState>, html: String, title: String) -> Res<()> {
    let label = format!("print-{}", std::time::SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis()).unwrap_or(0));
    state.print_html.lock().unwrap().insert(label.clone(), html);
    WebviewWindowBuilder::new(&app, &label, WebviewUrl::App("desktop/print.html".into()))
        .title(if title.is_empty() { "Print".to_string() } else { title })
        .inner_size(900.0, 1000.0)
        .build()
        .map_err(err)?;
    Ok(())
}

#[tauri::command]
fn take_print_html(window: tauri::WebviewWindow, state: State<'_, AppState>) -> Option<String> {
    state.print_html.lock().unwrap().remove(window.label())
}

#[tauri::command]
fn print_self(window: tauri::WebviewWindow) -> Res<()> {
    window.print().map_err(err)
}

#[derive(Serialize)]
struct Info {
    version: String,
    os: &'static str,
}

#[tauri::command]
fn app_info(app: AppHandle) -> Info {
    Info { version: app.package_info().version.to_string(), os: std::env::consts::OS }
}

// ---------- the app ----------

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let mut builder = tauri::Builder::default();
    // Must be the first plugin: a second launch (another right-click) hands its files to the open window and quits.
    #[cfg(desktop)]
    {
        builder = builder.plugin(tauri_plugin_single_instance::init(|app, argv, _cwd| {
            hand_over(app, argv.iter().skip(1).filter(|a| !a.starts_with('-')).map(PathBuf::from).collect());
        }));
    }
    builder
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .manage(AppState::default())
        .setup(|app| {
            let state = app.state::<AppState>();
            if let Ok(dir) = app.path().app_data_dir() {
                let file = dir.join("access.json");
                if let Some(a) = fs::read(&file).ok().and_then(|b| serde_json::from_slice::<Access>(&b).ok()) {
                    *state.access.lock().unwrap() = a;
                }
                *state.access_file.lock().unwrap() = Some(file);
            }
            // Windows (and Linux): the files are on the command line. Mac sends RunEvent::Opened instead.
            let args: Vec<PathBuf> = std::env::args_os().skip(1).map(PathBuf::from).filter(|p| !p.to_string_lossy().starts_with('-')).collect();
            hand_over(app.handle(), args);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            take_opened_files,
            stat,
            read_file,
            write_file,
            list_dir,
            remove,
            make_dir,
            rename,
            pick_open,
            pick_folder,
            pick_save,
            open_external,
            open_temp,
            print_html,
            take_print_html,
            print_self,
            app_info,
        ])
        .build(tauri::generate_context!())
        .expect("Finance Team Tools could not start")
        .run(|_app, _event| {
            #[cfg(any(target_os = "macos", target_os = "ios"))]
            if let tauri::RunEvent::Opened { urls } = _event {
                hand_over(_app, urls.into_iter().filter_map(|u| u.to_file_path().ok()).collect());
            }
        });
}
