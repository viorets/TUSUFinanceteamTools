// Find a tool (Ctrl/⌘+K): a dialog that lists the tools and a few real actions, filtered as you type (names, what
// they do, and English and Thai keywords). Arrows move, Enter opens, Esc closes and gives focus back.
// items: [{ group: 'Tools' | 'Actions', name, note, keys, own (the keys are the action's own), run() }]

let box = null;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fold = (s) => String(s).toLowerCase().normalize('NFC');

function score(it, q) {
  if (!q) return 1;
  const name = fold(it.name), rest = fold(`${it.note} ${it.keys || ''}`);
  const words = q.split(/\s+/).filter(Boolean);
  if (!words.every((w) => name.includes(w) || rest.includes(w))) return 0;
  // An action with its own keywords gets 2 more for a word that only those keywords hold ("compress pdf" → Make a
  // scanned PDF smaller, above Organise PDFs, whose keywords also say compress).
  const own = it.own ? words.filter((w) => !name.includes(w) && fold(it.keys).includes(w)).length * 2 : 0;
  return (name.startsWith(words[0]) ? 4 : 0) + words.filter((w) => name.includes(w)).length * 2 + own + (it.group === 'Tools' ? 1 : 0);
}

/** Opens the dialog; `opener` gets the focus back when it closes. */
export function openPalette(items, opener = document.activeElement) {
  if (box) { box.querySelector('input').focus(); return; }
  const mac = /Mac|iPhone|iPad/.test(navigator.platform || '');
  box = document.createElement('div'); box.className = 'pal-back';
  box.innerHTML = `<div class="pal" role="dialog" aria-modal="true" aria-label="Find a tool or an action">
    <div class="pal-in"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>
      <input type="text" role="combobox" aria-expanded="true" aria-controls="palList" aria-autocomplete="list" placeholder="Find a tool or an action" autocomplete="off" spellcheck="false" enterkeyhint="go">
      <kbd>Esc</kbd></div>
    <div id="palList" role="listbox" aria-label="Results"></div>
    <p class="pal-foot">${mac ? '⌘' : 'Ctrl'}+K opens this. In the Markdown editor's text, ${mac ? '⌘' : 'Ctrl'}+K adds a link; use Find a tool there.</p>
  </div>`;
  document.body.append(box);
  const input = box.querySelector('input'); const list = box.querySelector('#palList');
  let shown = []; let sel = 0;

  const close = (back = true) => { box?.remove(); box = null; document.removeEventListener('keydown', key, true); if (back) opener?.focus?.(); };
  const go = (it) => { close(false); it.run(); };
  const mark = () => {
    list.querySelectorAll('[role=option]').forEach((o, i) => o.setAttribute('aria-selected', String(i === sel)));
    const cur = list.querySelector(`#pal-o${sel}`); input.setAttribute('aria-activedescendant', cur ? cur.id : '');
    cur?.scrollIntoView({ block: 'nearest' });
  };
  const draw = () => {
    const q = fold(input.value.trim());
    shown = items.map((it) => [it, score(it, q)]).filter(([, s]) => s > 0).sort((a, b) => b[1] - a[1]).map(([it]) => it);
    // One group, then the other, each in score order: the group with the best match comes first (Tools on a tie).
    const tools = shown.filter((it) => it.group === 'Tools'); const acts = shown.filter((it) => it.group !== 'Tools');
    shown = acts.length && tools.length && score(acts[0], q) > score(tools[0], q) ? [...acts, ...tools] : [...tools, ...acts];
    sel = 0;
    if (!shown.length) { list.innerHTML = `<p class="pal-none">Nothing matches “${esc(input.value.trim())}”. Try a tool name, a file type such as pdf or xlsx, or a job such as merge or chart.</p>`; input.setAttribute('aria-activedescendant', ''); return; }
    let last = ''; let k = 0;
    list.innerHTML = shown.map((it) => {
      const head = it.group !== last ? `<div class="pal-h" role="presentation">${it.group}</div>` : ''; last = it.group;
      return `${head}<div class="pal-o" role="option" id="pal-o${k}" data-i="${k++}" aria-selected="false">${it.icon || ''}<span><b>${esc(it.name)}</b><small>${esc(it.note)}</small></span></div>`;
    }).join('');
    mark();
  };
  const key = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return; }
    if (e.key === 'Tab') { e.preventDefault(); input.focus(); return; } // focus stays in the dialog
    if (!shown.length) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + shown.length) % shown.length; mark(); }
    else if (e.key === 'Enter') { e.preventDefault(); go(shown[sel]); }
  };
  input.addEventListener('input', draw);
  document.addEventListener('keydown', key, true);
  list.addEventListener('click', (e) => { const o = e.target.closest('[role=option]'); if (o) go(shown[+o.dataset.i]); });
  list.addEventListener('pointermove', (e) => { const o = e.target.closest('[role=option]'); if (o && +o.dataset.i !== sel) { sel = +o.dataset.i; mark(); } });
  box.addEventListener('pointerdown', (e) => { if (e.target === box) close(); });
  draw(); input.focus();
}
