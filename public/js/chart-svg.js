// Chart SVG built for editing in Illustrator or Canva. Works on the parsed Plotly export (after gradientize), and:
// - puts each series' fill, line, markers and labels into one <g id="series-<name>">, so the series moves as one;
// - removes every clip-path and the <clipPath> definitions (Illustrator turns them into clipping masks that pin shapes
//   in place). The chart draws no mark outside its plot area: area fills run to zero and the axes include every value;
// - writes styles as plain attributes (fill, stroke, stroke-width …) with #rrggbb colours, which both apps read;
// - Illustrator: each area becomes ONE closed path, fill and outline together. It runs along the data points, down to
//   the baseline, back along it and closes; stroke-dasharray "<top edge length> <more than the whole outline>" draws
//   the outline on the top edge only. Moving a point moves the fill and the line together.
// - Canva: each area keeps its fill and its line as two paths inside the series group.
// Gradients stay in objectBoundingBox units (gradient.js), so a gradient follows its shape.

const SVG_PROPS = ['fill', 'fill-opacity', 'stroke', 'stroke-opacity', 'stroke-width', 'stroke-dasharray', 'stroke-linecap',
  'stroke-linejoin', 'stroke-miterlimit', 'opacity', 'font-family', 'font-size', 'font-weight', 'font-style', 'text-anchor'];
const DROP = new Set(['vector-effect', 'white-space', 'shape-rendering']); // screen-only, or not read by the apps

const num = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? +n.toFixed(3) : null; };
// rgb()/rgba() as #rrggbb; an rgba alpha becomes the matching *-opacity attribute.
function colour(v) {
  const m = /^rgba?\(([^)]+)\)$/i.exec(String(v).trim()); if (!m) return { c: v };
  const p = m[1].split(',').map((s) => parseFloat(s));
  const c = '#' + p.slice(0, 3).map((x) => Math.round(x).toString(16).padStart(2, '0')).join('');
  return { c, a: p.length > 3 ? p[3] : null };
}

/** style="…" to plain attributes on one element. */
function plainStyle(el) {
  const st = el.getAttribute('style'); if (st == null) return;
  const keep = []; const alpha = {}; // fill/stroke alpha from an rgba() colour, multiplied into its *-opacity
  for (const decl of st.split(';')) {
    const i = decl.indexOf(':'); if (i < 0) continue;
    const k = decl.slice(0, i).trim().toLowerCase(); let v = decl.slice(i + 1).trim(); if (!k || !v) continue;
    if (DROP.has(k)) continue;
    if (!SVG_PROPS.includes(k)) { keep.push(`${k}: ${v}`); continue; }
    if (k === 'fill' || k === 'stroke') { const { c, a } = colour(v); v = c; if (a != null) alpha[`${k}-opacity`] = a; }
    else if (/width|size|miterlimit/.test(k)) v = v.replace(/px$/, '');
    else if (k === 'stroke-dasharray') v = v.replace(/px/g, '').replace(/\s*,\s*/g, ' ');
    el.setAttribute(k, v); // a style value wins over an attribute of the same name, as in CSS
  }
  for (const [k, a] of Object.entries(alpha)) el.setAttribute(k, String(+((num(el.getAttribute(k) ?? 1) ?? 1) * a).toFixed(3)));
  if (keep.length) el.setAttribute('style', keep.join('; ')); else el.removeAttribute('style');
}

// "M0,207.83L72.45,207.83 …" -> [[x, y] …]; null unless it is one run of straight segments (M then L only).
function polyline(d) {
  const t = String(d || '').trim(); if (!/^M[^M]*$/i.test(t) || /[^MLml\d.,\s eE+-]/.test(t)) return null;
  const n = t.match(/-?\d*\.?\d+(?:e[-+]?\d+)?/gi)?.map(Number) || [];
  if (n.length < 4 || n.length % 2) return null;
  const pts = []; for (let i = 0; i < n.length; i += 2) pts.push([n[i], n[i + 1]]); return pts;
}
const len = (pts) => pts.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]), 0);
const fmt = (v) => String(+v.toFixed(2));

/** Illustrator: the area's fill and line as one closed path. Returns false (and leaves both) when the shapes are not
 *  the plain "fill to zero" area this chart draws. */
function mergeArea(fill, line) {
  const top = polyline(line.getAttribute('d')); const f = polyline(fill.getAttribute('d'));
  if (!top || !f || f.length !== top.length + 2) return false;
  const [[xr, y0], [xl, y1]] = f; const first = top[0], last = top.at(-1);
  // Plotly's tozeroy fill: the baseline from the last x to the first x, then the same points as the line.
  if (Math.abs(y0 - y1) > 0.01 || Math.abs(xr - last[0]) > 0.01 || Math.abs(xl - first[0]) > 0.01) return false;
  if (f.slice(2).some((p, i) => Math.abs(p[0] - top[i][0]) > 0.01 || Math.abs(p[1] - top[i][1]) > 0.01)) return false;
  const edge = len(top);
  const outline = edge + Math.abs(y0 - last[1]) + Math.abs(last[0] - first[0]) + Math.abs(y0 - first[1]);
  fill.setAttribute('d', `M${top.map((p) => p.map(fmt).join(',')).join('L')}L${fmt(last[0])},${fmt(y0)}L${fmt(first[0])},${fmt(y0)}Z`);
  for (const k of ['stroke', 'stroke-opacity', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'opacity']) {
    if (line.hasAttribute(k)) fill.setAttribute(k, line.getAttribute(k));
  }
  fill.setAttribute('stroke-dasharray', `${fmt(edge)} ${Math.ceil(outline) + 10}`);
  fill.setAttribute('class', 'area');
  line.remove();
  return true;
}

const idPart = (s) => String(s).normalize('NFC').replace(/[^\p{L}\p{N}_-]+/gu, '-').replace(/^-+|-+$/g, '') || 'series';

/**
 * Rework a parsed Plotly SVG export for editing. `target` is 'illustrator' or 'canva'; `names` are the series names
 * in drawing order (used for the group ids). Returns { series, merged }: groups made, areas made into one path.
 */
export function forEditing(svgDoc, target, names = []) {
  const svg = svgDoc.documentElement || svgDoc;
  // 1. No clipping: drop every clip-path and the definitions.
  svg.querySelectorAll('[clip-path]').forEach((el) => el.removeAttribute('clip-path'));
  svg.querySelectorAll('clipPath').forEach((el) => el.remove());
  // 2. Plain attributes everywhere (the trace group's stroke-miterlimit goes onto its shapes as an attribute too).
  svg.querySelectorAll('[style]').forEach(plainStyle);
  if (svg.getAttribute('style') === '') svg.removeAttribute('style');
  // 3. One group per series, in drawing order; a name used twice gets a number.
  const used = new Set(); let merged = 0;
  const traces = [...svg.querySelectorAll('.cartesianlayer .trace, .pielayer .trace, .treemaplayer .trace')];
  traces.forEach((g, i) => {
    let id = `series-${idPart(names[i] ?? `${i + 1}`)}`; for (let k = 2; used.has(id); k++) id = `series-${idPart(names[i] ?? i + 1)}-${k}`;
    used.add(id); g.setAttribute('id', id);
    const fill = g.querySelector(':scope > .fills path.js-fill'); const line = g.querySelector(':scope > .lines path.js-line');
    // Fill and line straight inside the series group (not in Plotly's nested fills/lines groups), fill first.
    const anchor = g.querySelector(':scope > .fills') || g.firstChild;
    if (line) g.insertBefore(line, anchor); if (fill) g.insertBefore(fill, line || anchor);
    if (target === 'illustrator' && fill && line && mergeArea(fill, line)) merged++;
    // Markers and value labels stay sub-groups (select one series' markers at once); only series groups start "series-".
    g.querySelector(':scope > .points')?.setAttribute('id', id.replace(/^series-/, 'markers-'));
    g.querySelector(':scope > .text')?.setAttribute('id', id.replace(/^series-/, 'labels-'));
  });
  // 4. Leftovers the apps would show as empty layers: invisible legend hit areas, the zero-size scrollbar, empty groups.
  svg.querySelectorAll('.legendtoggle, .scrollbar').forEach((el) => el.remove());
  svg.querySelectorAll('path:not([d])').forEach((el) => el.remove());
  let empty; do { empty = [...svg.querySelectorAll('g, defs')].filter((el) => !el.children.length && !el.textContent.trim()); empty.forEach((el) => el.remove()); } while (empty.length);
  return { series: traces.length, merged };
}
