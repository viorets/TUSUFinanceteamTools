// Prompt helpers of the Markdown editor (js/md-edit.js): counts with an estimate of tokens, {{name}} variables
// filled from a small form, copy as plain text, and a snippet library kept in this browser (localStorage), which
// can be exported to and imported from a JSON file (to share through OneDrive).

const segW = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('th', { granularity: 'word' }) : null;

/**
 * { chars, words, tokens }. tokens is a rule of thumb, not a real tokenizer: about 4 characters a token for English
 * and other Latin text, and about 1.5 for Thai (Thai letters cost more tokens). Shown as "about".
 */
export function stats(text) {
  const chars = [...text].length;
  const words = segW ? [...segW.segment(text)].filter((x) => x.isWordLike).length : (text.match(/\S+/g) || []).length;
  const thai = (text.match(/[฀-๿]/g) || []).length; const other = text.replace(/[฀-๿]/g, '').replace(/\s+/g, ' ').length;
  return { chars, words, tokens: Math.round(thai / 1.5 + other / 4) };
}

const VAR = /\{\{\s*([^{}\n]+?)\s*\}\}/g;
/** The {{name}} variables, each once, in the order they first appear (not inside code). */
export function vars(text) {
  const out = [];
  for (const m of stripCode(text).matchAll(VAR)) if (!out.includes(m[1])) out.push(m[1]);
  return out;
}
// code blocks and inline code blanked out (same length), so {{x}} in an example is not a variable
const stripCode = (t) => t.replace(/^( {0,3})(```|~~~)[\s\S]*?^ {0,3}\2.*$/gm, (m) => m.replace(/[^\n]/g, ' ')).replace(/`[^`\n]*`/g, (m) => ' '.repeat(m.length));
/** Each {{name}} with a value given is replaced; the others stay as they are. */
export function fill(text, values) {
  return text.replace(VAR, (m, k) => (values[k] != null && values[k] !== '' ? values[k] : m));
}

/** Markdown → plain text: no #, *, _, `, > or link brackets; list markers and line breaks kept; table pipes become tabs. */
export function plainText(md) {
  return md.split('\n').filter((l) => !/^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/.test(l) && !/^ {0,3}(```|~~~)/.test(l))
    .map((l) => {
      if (/^\s*\|.*\|\s*$/.test(l)) return l.trim().slice(1, -1).split('|').map((c) => c.trim()).join('\t');
      return l.replace(/^ {0,3}#{1,6}\s+/, '').replace(/^(\s*)>\s?/, '$1').replace(/^(\s*)[*+] /, '$1- ')
        .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1 ($2)')
        .replace(/(\*\*|__)(.+?)\1/g, '$2').replace(/(^|[\s(])[*_](\S(?:.*?\S)?)[*_](?=$|[\s).,:;!?])/g, '$1$2').replace(/~~(.+?)~~/g, '$1').replace(/`([^`]+)`/g, '$1');
    }).join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

// ---------- snippets ----------
const KEY = 'md-snippets';
export function loadSnippets() { try { const a = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(a) ? a.filter((s) => s && typeof s.name === 'string' && typeof s.text === 'string') : []; } catch { return []; } }
const saveSnippets = (a) => { try { localStorage.setItem(KEY, JSON.stringify(a)); return true; } catch { return false; } };
/** A JSON file's snippets added to `have`: a snippet with the same name is replaced. Returns { list, added, replaced }. */
export function mergeSnippets(have, incoming) {
  const list = have.map((s) => ({ ...s })); let added = 0; let replaced = 0;
  (Array.isArray(incoming) ? incoming : incoming?.snippets || []).forEach((s) => {
    if (!s || typeof s.name !== 'string' || typeof s.text !== 'string' || !s.name.trim()) return;
    const i = list.findIndex((x) => x.name === s.name.trim());
    if (i >= 0) { list[i] = { ...list[i], text: s.text }; replaced++; } else { list.push({ id: Math.random().toString(36).slice(2, 10), name: s.name.trim(), text: s.text }); added++; }
  });
  return { list, added, replaced };
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/**
 * The Prompt panel in `el`. api: { text(), selection(), insert(text), say(msg), download(bytes, name, type), docName() }.
 * Returns { draw() } (counts and variables follow the text).
 */
export function mountPrompt(el, api) {
  el.innerHTML = `<section class="md-pr"><h4>This text</h4><dl class="md-pr-stats" id="mdPrStats"></dl>
      <p class="md-sp-note">Tokens are an estimate (about 4 characters a token in English, 1.5 in Thai), not a count by a real tokenizer.</p>
      <div class="md-pr-acts"><button type="button" class="md-sp-btn" id="mdPrPlain">Copy as plain text</button></div></section>
    <section class="md-pr"><h4>Variables</h4><div id="mdPrVars"></div></section>
    <section class="md-pr"><h4>Snippets <span class="md-sp-quiet">kept in this browser</span></h4>
      <div class="md-pr-new"><label for="mdPrName" class="vt-sr">Snippet name</label><input type="text" id="mdPrName" placeholder="Name for the selected text" autocomplete="off"><button type="button" class="md-sp-btn" id="mdPrAdd">Save as snippet</button></div>
      <ul class="md-pr-list" id="mdPrList"></ul>
      <div class="md-pr-acts"><button type="button" class="md-sp-btn md-sp-quietbtn" id="mdPrExport">Export…</button><button type="button" class="md-sp-btn md-sp-quietbtn" id="mdPrImport">Import…</button><input type="file" id="mdPrFile" accept=".json,application/json" hidden></div></section>`;
  const $ = (s) => el.querySelector(s);
  const values = {}; let shownVars = '';
  const copy = async (t, what) => { try { await navigator.clipboard.writeText(t); api.say(`${what} copied`); } catch { api.say('This browser did not allow copying. Select the text and copy it instead.'); } };
  function draw() {
    const t = api.text(); const s = stats(t);
    $('#mdPrStats').innerHTML = `<div><dt>Characters</dt><dd>${s.chars.toLocaleString()}</dd></div><div><dt>Words</dt><dd>${s.words.toLocaleString()}</dd></div><div><dt>Tokens</dt><dd>about ${s.tokens.toLocaleString()}</dd></div>`;
    const vs = vars(t); const key = vs.join('\u0001');
    if (key === shownVars) return; shownVars = key; // the form keeps its focus and values while the text changes elsewhere
    $('#mdPrVars').innerHTML = vs.length ? `<p class="md-sp-note">Fill in the {{names}} in the text, then copy the prompt with them filled. The text itself does not change.</p>${vs.map((v, i) => `<label class="md-pr-var" for="mdPrV${i}">${esc(v)}</label><textarea id="mdPrV${i}" data-v="${esc(v)}" rows="1">${esc(values[v] || '')}</textarea>`).join('')}<div class="md-pr-acts"><button type="button" class="md-sp-btn md-sp-main" id="mdPrFill">Copy filled prompt</button></div>`
      : '<p class="md-sp-note">None. Write {{name}} in the text to get a box for it here, for example {{project}} or {{deadline}}.</p>';
  }
  $('#mdPrVars').addEventListener('input', (e) => { if (e.target.dataset.v != null) values[e.target.dataset.v] = e.target.value; });
  $('#mdPrVars').addEventListener('click', (e) => {
    if (e.target.id !== 'mdPrFill') return;
    const left = vars(api.text()).filter((v) => !values[v]);
    copy(fill(api.text(), values), left.length ? `The prompt (with ${left.length} left as {{…}}: ${left.slice(0, 3).join(', ')})` : 'The filled prompt');
  });
  $('#mdPrPlain').onclick = () => copy(plainText(api.text()), 'The plain text');
  // snippets
  function list() {
    const a = loadSnippets();
    $('#mdPrList').innerHTML = a.length ? a.map((s) => `<li><button type="button" class="md-pr-ins" data-id="${esc(s.id)}" title="Insert at the cursor: ${esc(s.text.slice(0, 120))}"><b>${esc(s.name)}</b><small>${esc(s.text.replace(/\s+/g, ' ').slice(0, 70))}</small></button><button type="button" class="md-pr-del" data-del="${esc(s.id)}" aria-label="Remove the snippet ${esc(s.name)}" title="Remove">×</button></li>`).join('')
      : '<li class="md-sp-note">No snippets yet. Select text, give it a name and choose Save as snippet.</li>';
  }
  $('#mdPrAdd').onclick = () => {
    const text = api.selection(); const name = $('#mdPrName').value.trim();
    if (!text.trim()) { api.say('Select the text for the snippet first.'); return; }
    if (!name) { $('#mdPrName').focus(); api.say('Give the snippet a name.'); return; }
    const { list: a, replaced } = mergeSnippets(loadSnippets(), [{ name, text }]);
    if (!saveSnippets(a)) { api.say('Could not keep the snippet: this browser\'s storage is full or switched off.'); return; }
    $('#mdPrName').value = ''; list(); api.say(replaced ? `Snippet "${name}" replaced` : `Snippet "${name}" saved in this browser`);
  };
  $('#mdPrList').addEventListener('click', (e) => {
    const del = e.target.closest('[data-del]');
    if (del) { const a = loadSnippets(); const s = a.find((x) => x.id === del.dataset.del); saveSnippets(a.filter((x) => x !== s)); list(); if (s) api.say(`Snippet "${s.name}" removed`); return; }
    const b = e.target.closest('[data-id]'); if (!b) return; const s = loadSnippets().find((x) => x.id === b.dataset.id); if (s) { api.insert(s.text); api.say(`Inserted "${s.name}"`); }
  });
  $('#mdPrExport').onclick = () => {
    const a = loadSnippets(); if (!a.length) { api.say('No snippets to export yet.'); return; }
    api.download(new TextEncoder().encode(JSON.stringify({ kind: 'tusu-md-snippets', version: 1, snippets: a.map(({ name, text }) => ({ name, text })) }, null, 2)), 'snippets.json', 'application/json');
    api.say(`${a.length} snippet${a.length > 1 ? 's' : ''} exported to snippets.json`);
  };
  $('#mdPrImport').onclick = () => $('#mdPrFile').click();
  $('#mdPrFile').onchange = async (e) => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    let data; try { data = JSON.parse(await f.text()); } catch { api.say(`${f.name} is not a snippets file (JSON).`); return; }
    const { list: a, added, replaced } = mergeSnippets(loadSnippets(), data);
    if (!added && !replaced) { api.say(`${f.name} has no snippets.`); return; }
    saveSnippets(a); list(); api.say(`From ${f.name}: ${added} added${replaced ? `, ${replaced} replaced (same name)` : ''}`);
  };
  list(); draw();
  return { draw };
}
