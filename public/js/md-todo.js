// To-do view of the Markdown editor (js/md-edit.js): the tasks in the text ("- [ ] …" and "- [x] …"), grouped by
// the heading above them, with due dates written as @2026-11-20. The pure functions work on the text alone (Node
// checks in ftt-checks/mdtodo-test.mjs); mountTodo draws the side panel.

const TASK = /^(\s*)(?:[-*+]|\d+[.)]) \[([ xX])\] ?(.*)$/;
const FENCE = /^ {0,3}(```|~~~)/;
const HEAD = /^ {0,3}(#{1,6})\s+(.*?)\s*#*\s*$/;
const DUE = /@(\d{4}-\d{2}-\d{2})\b/;

/** text → [{ line (0-based), at (offset of the box's x or space), done, text, heading, due, depth }] */
export function tasks(text) {
  const out = []; let heading = ''; let code = false; let off = 0;
  text.split('\n').forEach((l, line) => {
    if (FENCE.test(l)) code = !code;
    else if (!code) {
      const h = HEAD.exec(l); if (h) heading = h[2];
      const m = TASK.exec(l);
      if (m) out.push({ line, at: off + l.indexOf('[') + 1, done: m[2] !== ' ', text: m[3].trim(), heading, due: DUE.exec(m[3])?.[1] || null, depth: m[1].replace(/\t/g, '  ').length });
    }
    off += l.length + 1;
  });
  return out;
}

/** "7 of 12 done" (null when the text has no tasks). */
export function progressText(list) {
  if (!list.length) return null;
  return `${list.filter((t) => t.done).length} of ${list.length} done`;
}

/** A due date against today (YYYY-MM-DD, the device's day): 'overdue', 'today', 'soon' (within 3 days) or 'later'. */
export function dueState(due, today) {
  if (!due) return null;
  const d = (s) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
  const days = Math.round((d(due) - d(today)) / 864e5);
  return days < 0 ? 'overdue' : days === 0 ? 'today' : days <= 3 ? 'soon' : 'later';
}
export const todayIso = (now = new Date()) => `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

/**
 * Done tasks go to the bottom of their own list, keeping their order and the lines nested under them. A list is a
 * run of items at one indent with nothing between them but their nested lines; other lists, headings, blank lines
 * and code are left exactly as they are. Returns the new text (the same text when nothing moves).
 */
export function moveDoneToBottom(text) {
  const ls = text.split('\n'); const out = []; let i = 0; let code = false;
  const ITEM = /^(\s*)(?:[-*+]|\d+[.)]) /;
  const ind = (l) => l.match(/^\s*/)[0].replace(/\t/g, '  ').length;
  while (i < ls.length) {
    const l = ls[i];
    if (FENCE.test(l)) { code = !code; out.push(l); i++; continue; }
    const m = !code && ITEM.exec(l);
    if (!m) { out.push(l); i++; continue; }
    // the run of items at this indent; each item takes the deeper lines after it
    const base = ind(l); const items = [];
    while (i < ls.length && ITEM.test(ls[i]) && ind(ls[i]) === base && !FENCE.test(ls[i])) {
      const it = [ls[i++]];
      while (i < ls.length && ls[i].trim() && ind(ls[i]) > base) it.push(ls[i++]);
      items.push(it);
    }
    const done = (it) => { const t = TASK.exec(it[0]); return !!t && t[2] !== ' '; };
    const moved = [...items.filter((it) => !done(it)), ...items.filter(done)];
    // a numbered list keeps counting from its first number in the new order (1, 2, 3, not 1, 3, 2)
    const NUM = /^(\s*)(\d+)([.)] )/; const first = NUM.exec(items[0][0]);
    if (first && moved.some((it, k) => it !== items[k])) moved.forEach((it, k) => { it[0] = it[0].replace(NUM, (_, sp, n, d) => `${sp}${+first[2] + k}${d}`); });
    out.push(...moved.flat());
  }
  return out.join('\n');
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const DUE_WORD = { overdue: 'overdue', today: 'due today', soon: 'due soon', later: 'due' };
const shortDate = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

/**
 * The Tasks panel in `el`. api: { text(), tick(task), replaceAll(text, note), goToLine(n) }. Returns { draw() }.
 */
export function mountTodo(el, api) {
  let onlyOpen = false; try { onlyOpen = localStorage.getItem('md-todo-open') === '1'; } catch { /* default */ }
  el.innerHTML = `<div class="md-sp-head"><p class="md-sp-sum" id="mdTodoSum" aria-live="polite"></p>
      <label class="md-chk"><input type="checkbox" id="mdTodoOpen"${onlyOpen ? ' checked' : ''}> Only open tasks</label>
      <button type="button" class="md-sp-btn" id="mdTodoMove">Move done to the bottom</button></div>
    <div class="md-sp-list" id="mdTodoList"></div>`;
  const $ = (s) => el.querySelector(s);
  $('#mdTodoOpen').onchange = (e) => { onlyOpen = e.target.checked; try { localStorage.setItem('md-todo-open', onlyOpen ? '1' : '0'); } catch { /* not kept */ } draw(); };
  $('#mdTodoMove').onclick = () => {
    const t = api.text(); const n = moveDoneToBottom(t);
    api.replaceAll(n, n === t ? 'The done tasks are already at the bottom of their lists' : 'Done tasks moved to the bottom of their lists (Undo puts them back)');
  };
  let list = [];
  function draw() {
    list = tasks(api.text()); const today = todayIso();
    $('#mdTodoSum').textContent = list.length ? progressText(list) : 'No tasks yet. A task is a line like "- [ ] Send the receipts @2026-12-10".';
    $('#mdTodoMove').disabled = !list.some((t) => t.done);
    const shown = list.filter((t) => !onlyOpen || !t.done);
    const groups = new Map(); shown.forEach((t) => { const g = t.heading || 'No heading'; if (!groups.has(g)) groups.set(g, []); groups.get(g).push(t); });
    $('#mdTodoList').innerHTML = list.length && !shown.length ? '<p class="md-sp-empty">Every task is done.</p>' : [...groups].map(([g, ts]) => `<section class="md-td-g"><h4>${esc(g)} <span>${ts.filter((t) => t.done).length}/${ts.length}</span></h4><ul>${ts.map((t) => {
      const st = dueState(t.due, today); const k = list.indexOf(t);
      return `<li class="md-td${t.done ? ' md-td-done' : ''}" style="--d:${Math.min(4, Math.floor(t.depth / 2))}"><input type="checkbox" data-k="${k}"${t.done ? ' checked' : ''} aria-label="Done: ${esc(t.text || 'task')}"><button type="button" class="md-td-t" data-go="${t.line}">${esc(t.text.replace(DUE, '').trim() || '(empty task)')}</button>${st ? `<span class="md-due md-due-${st}">${DUE_WORD[st]} ${shortDate(t.due)}</span>` : ''}</li>`;
    }).join('')}</ul></section>`).join('');
  }
  $('#mdTodoList').addEventListener('change', (e) => { const k = +e.target.dataset.k; if (!Number.isNaN(k) && list[k]) api.tick(list[k]); });
  $('#mdTodoList').addEventListener('click', (e) => { const b = e.target.closest('[data-go]'); if (b) api.goToLine(+b.dataset.go + 1); });
  draw();
  return { draw };
}
