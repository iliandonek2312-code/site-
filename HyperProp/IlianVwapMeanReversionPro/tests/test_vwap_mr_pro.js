// =============================================================================
//  Tests hors plateforme de ILIAN VWAP MEAN REVERSION PRO (Node.js, sans dépendance)
//  Lancer : node HyperProp/IlianVwapMeanReversionPro/tests/test_vwap_mr_pro.js
//
//  Le script est chargé tel quel ; "input" et "request" sont simulés comme le
//  documente Hyperprop (chaque déclaration renvoie la valeur en vigueur).
//  Les bougies ont la forme documentée : { time: Date, o, h, l, c, v }.
// =============================================================================
'use strict';
const fs = require('fs');
const nodePath = require('path');

const SRC_PATH = nodePath.join(__dirname, '..', 'ilian_vwap_mr_pro.js');
const SRC = fs.readFileSync(SRC_PATH, 'utf8');

// ---------------------------------------------------------------- chargement
function slug(label) {
  return String(label).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}
function slugAscii(label) {   // variante plus stricte : tout caractère non ASCII disparaît
  return String(label).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

const EXPORTS = ['compute', 'analyze', 'readParams', 'computeStats', 'evaluateOutcome', 'runLeg', 'newAgg', 'addAgg',
  'profitFactor', 'sessionOf', 'usEasternOffsetMinutes', 'detectInstrument', 'tradeLevels', 'classOf', 'levelOf',
  'zoneName', 'totalScore', 'fade', 'decimalsOf', 'roundTick', 'parseWindow', 'inWindow', 'sessionBucket'];

function load(overrides) {
  overrides = overrides || {};
  const decls = [];
  const used = new Set();
  function declare(kind, label, def, extra) {
    const opts = kind === 'int' || kind === 'float' ? extra : null;
    const key = (opts && opts.key) || slug(label);
    decls.push({ kind: kind, label: label, def: def, extra: extra, key: key });
    used.add(key);
    return Object.prototype.hasOwnProperty.call(overrides, key) ? overrides[key] : def;
  }
  const input = {
    int: (l, d, o) => declare('int', l, d, o),
    float: (l, d, o) => declare('float', l, d, o),
    bool: (l, d) => declare('bool', l, d),
    color: (l, d) => declare('color', l, d),
    string: (l, d) => declare('string', l, d),
    select: (l, d, ch) => declare('select', l, d, ch),
    source: (l, d) => declare('source', l, d),
  };
  const request = { bars: () => { throw new Error('request.bars non utilisé'); } };
  const factory = new Function('input', 'request', SRC + '\nreturn {' + EXPORTS.map(n => n + ': ' + n).join(', ') + '};');
  const mod = factory(input, request);
  for (const k of Object.keys(overrides)) if (!used.has(k)) throw new Error('réglage inconnu dans le test : ' + k);
  mod.decls = decls;
  return mod;
}

// ---------------------------------------------------------------- données
function rng(seed) {
  let s = seed >>> 0;
  return function () { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function gauss(r) { let u = 0, v = 0; while (u === 0) u = r(); v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
function roundTo(x, tick) { return Math.round(x / tick) * tick; }

// Séance CME Globex : 18:00 -> 17:00 heure de New York, lun.-ven. Renvoie les ouvertures (ms UTC).
function globexTimes(startUtcMs, count, periodMs, mod) {
  const out = [];
  let t = startUtcMs;
  while (out.length < count) {
    const off = mod.usEasternOffsetMinutes(t);
    const et = new Date(t + off * 60000);
    const dow = et.getUTCDay(), m = et.getUTCHours() * 60 + et.getUTCMinutes();
    const closed = (m >= 17 * 60 && m < 18 * 60) || dow === 6 || (dow === 5 && m >= 17 * 60) || (dow === 0 && m < 18 * 60);
    if (!closed) out.push(t);
    t += periodMs;
  }
  return out;
}

// Marche aléatoire avec volatilité variable, retour partiel à la moyenne et volume intrajournalier.
function synthBars(opts, mod) {
  const r = rng(opts.seed || 1);
  const tick = opts.tick, period = opts.periodMs;
  const times = globexTimes(opts.start, opts.count, period, mod);
  const bars = [];
  let price = opts.price, vol = opts.vol, anchor = opts.price;
  for (let k = 0; k < times.length; k++) {
    vol = Math.max(opts.vol * 0.3, Math.min(opts.vol * 4, vol * (1 + 0.08 * gauss(r)) + 0.02 * (opts.vol - vol)));
    if (k % 600 === 0) anchor = price;
    const drift = (opts.meanRev || 0) * (anchor - price);
    const o = roundTo(price, tick);
    const steps = 4;
    let hi = o, lo = o, p = o;
    for (let s = 0; s < steps; s++) { p += drift / steps + vol * gauss(r) / Math.sqrt(steps); hi = Math.max(hi, p); lo = Math.min(lo, p); }
    const c = roundTo(p, tick);
    const h = roundTo(Math.max(hi + Math.abs(gauss(r)) * vol * 0.3, o, c), tick);
    const l = roundTo(Math.min(lo - Math.abs(gauss(r)) * vol * 0.3, o, c), tick);
    const v = Math.max(1, Math.round(opts.volume * (0.5 + r()) * (1 + Math.abs(c - o) / vol)));
    bars.push({ time: new Date(times[k]), o: o, h: h, l: l, c: c, v: v });
    price = c;
  }
  return bars;
}

const NQ_CHART_1M = { symbol: 'NQZ6', exchange: 'CME', market: 'futures', description: 'Nasdaq 100 E-mini Futures', timeframe: '1m', timeframeMs: 60000, tickSize: 0.25, pointValue: 20 };
const NQ_CHART_5M = Object.assign({}, NQ_CHART_1M, { timeframe: '5m', timeframeMs: 300000 });
const GC_CHART_1M = { symbol: 'GCG7', exchange: 'COMEX', market: 'futures', description: 'Gold Futures', timeframe: '1m', timeframeMs: 60000, tickSize: 0.1, pointValue: 100 };
const GC_CHART_5M = Object.assign({}, GC_CHART_1M, { timeframe: '5m', timeframeMs: 300000 });

const START_SUMMER = Date.UTC(2026, 5, 1, 22, 0);   // lun. 1er juin 2026 18:00 New York (UTC-4)
const START_WINTER = Date.UTC(2026, 0, 12, 23, 0);  // lun. 12 janv. 2026 18:00 New York (UTC-5)

function nqBars(count, seed, periodMs, mod, extra) {
  return synthBars(Object.assign({ seed: seed, start: START_SUMMER, count: count, periodMs: periodMs || 60000, tick: 0.25,
    price: 21000, vol: (periodMs === 300000 ? 9 : 4), volume: 400, meanRev: 0.004 }, extra || {}), mod);
}
function gcBars(count, seed, periodMs, mod, extra) {
  return synthBars(Object.assign({ seed: seed, start: START_WINTER, count: count, periodMs: periodMs || 60000, tick: 0.1,
    price: 2650, vol: (periodMs === 300000 ? 1.4 : 0.6), volume: 120, meanRev: 0.004 }, extra || {}), mod);
}

// ---------------------------------------------------------------- références indépendantes
function refSessionVwap(bars, mod, startMin, endMin) {
  const n = bars.length, vw = new Array(n).fill(NaN), sd = new Array(n).fill(NaN);
  let key = null, members = [];
  for (let i = 0; i < n; i++) {
    const t = bars[i].time.getTime();
    const s = mod.sessionOf(t, startMin, endMin);
    if (!s.inSession) { key = null; members = []; continue; }
    if (s.key !== key) { key = s.key; members = []; }
    members.push(i);
    let sw = 0, swx = 0;
    for (const j of members) { const b = bars[j]; const x = (b.h + b.l + b.c) / 3; sw += b.v; swx += b.v * x; }
    const m = swx / sw;
    let sv = 0;
    for (const j of members) { const b = bars[j]; const x = (b.h + b.l + b.c) / 3; sv += b.v * (x - m) * (x - m); }
    vw[i] = m; sd[i] = Math.sqrt(sv / sw);
  }
  return { vw, sd };
}
function refAtr(bars, len) {
  const n = bars.length, out = new Array(n).fill(NaN);
  const tr = bars.map((b, i) => i === 0 ? b.h - b.l : Math.max(b.h - b.l, Math.abs(b.h - bars[i - 1].c), Math.abs(b.l - bars[i - 1].c)));
  let s = 0;
  for (let i = 0; i < len; i++) s += tr[i];
  out[len - 1] = s / len;
  for (let i = len; i < n; i++) out[i] = (out[i - 1] * (len - 1) + tr[i]) / len;
  return out;
}
function refEma(xs, len) {
  const n = xs.length, out = new Array(n).fill(NaN), a = 2 / (len + 1);
  let s = 0;
  for (let i = 0; i < len; i++) s += xs[i];
  out[len - 1] = s / len;
  for (let i = len; i < n; i++) out[i] = a * xs[i] + (1 - a) * out[i - 1];
  return out;
}
function refAdx(bars, len) {
  // Wilder : sommes lissées amorcées par la moyenne des "len" premières valeurs (à partir de la bougie 1)
  const n = bars.length;
  const tr = [], pdm = [], mdm = [];
  for (let i = 1; i < n; i++) {
    const b = bars[i], p = bars[i - 1];
    tr.push(Math.max(b.h - b.l, Math.abs(b.h - p.c), Math.abs(b.l - p.c)));
    const up = b.h - p.h, dn = p.l - b.l;
    pdm.push(up > dn && up > 0 ? up : 0); mdm.push(dn > up && dn > 0 ? dn : 0);
  }
  const smooth = (xs) => { const o = new Array(xs.length).fill(NaN); let s = 0; for (let k = 0; k < len; k++) s += xs[k]; o[len - 1] = s / len; for (let k = len; k < xs.length; k++) o[k] = (o[k - 1] * (len - 1) + xs[k]) / len; return o; };
  const st = smooth(tr), sp = smooth(pdm), sm = smooth(mdm);
  const dx = [], idx = [];
  for (let k = len - 1; k < tr.length; k++) { const p = 100 * sp[k] / st[k], m = 100 * sm[k] / st[k]; dx.push(Math.abs(p - m) / ((p + m) || 1)); idx.push(k + 1); }
  const out = new Array(n).fill(NaN);
  const sdx = smooth(dx);
  for (let q = len - 1; q < dx.length; q++) out[idx[q]] = 100 * sdx[q];
  return out;
}

// ---------------------------------------------------------------- outils de test
const tests = [];
function test(name, fn) { tests.push({ name, fn }); }
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion'); }
function near(a, b, tol, msg) { if (!(Math.abs(a - b) <= tol)) throw new Error((msg || 'écart') + ' : ' + a + ' vs ' + b); }

function sigKey(s) { return s.i + ':' + s.side + ':' + s.r + ':' + s.score + ':' + s.entry + ':' + s.stop + ':' + s.tp1 + ':' + s.tp2; }
function confirmed(A) { return A.signals.filter(s => !s.provisional); }

// Retournement baissier construit à partir de la VWAP et du σ courants : séance en
// range, poussée haussière rapide jusqu'à environ +2,3σ, étoile filante dont la mèche
// traverse +2σ (jusqu'à +3,2σ) et qui clôture sous +2σ avec un fort volume, puis
// (après opts.delay bougies d'attente à l'intérieur de l'étoile filante) bougie de
// confirmation qui clôture sous le bas de l'étoile filante.
function sellScenario(mod, opts) {
  opts = opts || {};
  const r = rng(7);
  const tick = 0.25, base = 21000;
  const times = globexTimes(START_SUMMER, 400, 60000, mod);
  const bars = [];
  let sw = 0, mean = 0, m2 = 0;
  const stats = () => ({ vw: mean, sd: Math.sqrt(Math.max(m2 / sw, 0)) });
  const push = (o, h, l, c, v) => {
    const b = { time: new Date(times[bars.length]), o: roundTo(o, tick), h: roundTo(h, tick), l: roundTo(l, tick), c: roundTo(c, tick), v: v };
    b.h = Math.max(b.h, b.o, b.c); b.l = Math.min(b.l, b.o, b.c);
    bars.push(b);
    const x = (b.h + b.l + b.c) / 3, nw = sw + v, d = x - mean, nm = mean + d * v / nw;
    m2 += v * d * (x - nm); mean = nm; sw = nw;
    return b;
  };
  let p = base;
  for (let k = 0; k < 160; k++) {                       // range autour de 21000
    const o = p, c = base + 12 * Math.sin(k / 9) + 3 * gauss(r);
    push(o, Math.max(o, c) + 1 + r(), Math.min(o, c) - 1 - r(), c, 300 + Math.round(100 * r()));
    p = bars[bars.length - 1].c;
  }
  for (let k = 0; k < 20; k++) {                        // poussée haussière rapide
    const s = stats();
    if (p >= s.vw + 2.3 * s.sd) break;
    const o = p, c = o + 4.5;
    push(o, c + 0.5, o - 0.5, c, 450 + 20 * k);
    p = bars[bars.length - 1].c;
  }
  const s = stats();
  const o = p;                                          // étoile filante
  push(o, s.vw + 3.2 * s.sd, Math.min(o, s.vw + 1.85 * s.sd) - 0.5, s.vw + 1.85 * s.sd, 1400);
  const R = bars.length - 1;
  p = bars[R].c;
  for (let k = 0; k < (opts.delay || 0); k++) {        // attente à l'intérieur de l'étoile filante
    push(p, p + 1, p - 1, p + 0.25, 500);
    p = bars[bars.length - 1].c;
  }
  if (opts.invalidate) push(p, bars[R].h + 3, p - 1, p + 2, 900);
  else push(p, p + 0.5, bars[R].l - 1, bars[R].l - 0.25, 900);
  const C = bars.length - 1;
  p = bars[C].c;
  for (let k = 0; k < 120; k++) {                       // retour vers la VWAP (ou pas)
    const o2 = p, c2 = o2 + (opts.noReturn ? 0.6 : -1.2) + 0.5 * gauss(r);
    push(o2, Math.max(o2, c2) + 0.75, Math.min(o2, c2) - 0.75, c2, 350);
    p = bars[bars.length - 1].c;
  }
  return { bars, R, C };
}
function mirrorBars(bars, B) {
  return bars.map(b => ({ time: b.time, o: 2 * B - b.o, h: 2 * B - b.l, l: 2 * B - b.h, c: 2 * B - b.c, v: b.v }));
}

// Mini-série construite à la main pour l'évaluation des sorties (tableaux seuls).
function fakeSeries(rows, sess) {
  const n = rows.length, A = { n: n, O: [], H: [], L: [], C: [], inSess: [], sessId: [], lastClosedIdx: n - 1 };
  rows.forEach((r, k) => { A.O.push(r[0]); A.H.push(r[1]); A.L.push(r[2]); A.C.push(r[3]); A.inSess.push(1); A.sessId.push(sess ? sess[k] : 0); });
  return A;
}

function checkOutput(out, n, label) {
  assert(Array.isArray(out.plots), label + ' plots');
  for (const p of out.plots) {
    assert(p.values.length === n, label + ' longueur plot ' + p.title);
    for (const v of p.values) assert(v === null || (typeof v === 'number' && isFinite(v)), label + ' valeur plot');
    assert(['line', 'dashed', 'dotted', 'histogram'].indexOf(p.style) >= 0, label + ' style ' + p.style);
  }
  const caps = { markers: 2000, labels: 2000, lines: 2000, bg: 2000 };
  for (const k in caps) if (out[k]) assert(out[k].length <= caps[k], label + ' ' + k + ' ' + out[k].length);
  if (out.boxes) assert(out.boxes.length <= 2000, label + ' boxes ' + out.boxes.length);
  if (out.tables) {
    assert(out.tables.length <= 20, label + ' tables');
    for (const t of out.tables) {
      assert(t.cells.length <= 100, label + ' lignes');
      for (const row of t.cells) {
        assert(row.length <= 20, label + ' colonnes');
        for (const c of row) assert(typeof c === 'string' || typeof c === 'number' || (c && typeof c.text === 'string'), label + ' cellule');
      }
    }
  }
  const json = JSON.stringify(out);
  assert(!/NaN|Infinity|undefined/.test(json.replace(/"[^"]*"/g, '""')), label + ' données non simples');
  for (const k of ['markers', 'labels']) for (const m of out[k] || []) {
    assert(typeof m.x === 'number' && isFinite(m.x), label + ' x');
    assert(m.y === 'above' || m.y === 'below' || (typeof m.y === 'number' && isFinite(m.y)), label + ' y');
  }
  for (const m of out.markers || []) assert(['triangle-up', 'triangle-down', 'circle', 'square', 'arrow-up', 'arrow-down'].indexOf(m.shape) >= 0, label + ' forme');
  for (const l of out.labels || []) assert(['up', 'down', 'left', 'right', 'center'].indexOf(l.anchor) >= 0, label + ' ancre');
  for (const l of out.lines || []) {
    for (const k of ['x1', 'x2', 'y1', 'y2']) assert(isFinite(l[k]), label + ' ligne ' + k);
    assert(['solid', 'dashed', 'dotted'].indexOf(l.style) >= 0, label + ' style de ligne');
  }
  for (const b of out.boxes || []) for (const k of ['x1', 'x2', 'y1', 'y2']) assert(isFinite(b[k]), label + ' boîte ' + k);
}
function cellText(c) { return typeof c === 'string' || typeof c === 'number' ? String(c) : c.text; }
function tableRows(t) { return t.cells.map(r => r.map(cellText)); }
function rowValue(t, name) { const r = tableRows(t).find(x => x[0] === name); return r ? r[1] : undefined; }

// =============================================================================
//  TESTS
// =============================================================================
test('Réglages : déclarations valides, clés uniques (y compris slugs stricts)', () => {
  const mod = load();
  const seen = new Map(), seenAscii = new Map(), labels = new Set();
  for (const d of mod.decls) {
    assert(!labels.has(d.label), 'libellé en double : ' + d.label); labels.add(d.label);
    assert(!seen.has(d.key), 'clé en double : ' + d.key + ' (' + d.label + ' / ' + seen.get(d.key) + ')'); seen.set(d.key, d.label);
    const k2 = d.extra && d.extra.key ? d.extra.key : slugAscii(d.label);
    assert(!seenAscii.has(k2), 'slug ASCII en double : ' + k2); seenAscii.set(k2, d.label);
    if (d.kind === 'select') {
      const values = d.extra.map(c => typeof c === 'string' ? c : c.value);
      assert(values.indexOf(d.def) >= 0, 'défaut absent des choix : ' + d.label);
      assert(new Set(values).size === values.length, 'choix en double : ' + d.label);
    }
    if (d.kind === 'int' || d.kind === 'float') {
      assert(typeof d.def === 'number' && isFinite(d.def), 'défaut numérique : ' + d.label);
      if (d.kind === 'int') assert(Number.isInteger(d.def), 'défaut entier : ' + d.label);
      if (d.extra.min !== undefined) assert(d.def >= d.extra.min, 'défaut < min : ' + d.label);
      if (d.extra.max !== undefined) assert(d.def <= d.extra.max, 'défaut > max : ' + d.label);
      for (const k of Object.keys(d.extra)) assert(['key', 'min', 'max', 'step'].indexOf(k) >= 0, 'option non documentée : ' + k);
    }
    if (d.kind === 'color') assert(/^#[0-9A-Fa-f]{6}$|^rgba\(\d+,\d+,\d+,[0-9.]+\)$/.test(d.def), 'couleur : ' + d.label);
    if (d.kind === 'bool') assert(typeof d.def === 'boolean', 'booléen : ' + d.label);
  }
  // les sept fonctionnalités demandées ont leurs réglages
  for (const g of ['VWAP · ', 'Bandes ±1 · ', 'Bandes ±2 · ', 'Bandes ±3 · ', 'Extension · ', 'Rejet · ', 'Confirmation · ', 'Tendance · ', 'Score · ', 'Signal · ', 'Objectifs · ']) {
    assert(mod.decls.some(d => d.label.indexOf(g) === 0), 'groupe absent : ' + g);
  }
  assert(mod.decls.length > 100, 'nombre de réglages : ' + mod.decls.length);
  console.log('    ' + mod.decls.length + ' réglages');
});

test('Bac à sable Hyperprop : aucune API interdite dans le script', () => {
  const code = SRC.replace(/\/\/.*$/gm, '').replace(/'(?:[^'\\\n]|\\.)*'/g, "''");
  const forbidden = [/\bnew\s+Function\b/, /\beval\s*\(/, /\bwindow\b/, /\bdocument\b/, /\blocalStorage\b/, /\bsessionStorage\b/,
    /\bfetch\s*\(/, /\bsetTimeout\b/, /\bsetInterval\b/, /\basync\b/, /\bawait\b/, /\bimport\s*\(/, /\brequire\s*\(/, /\bXMLHttpRequest\b/];
  for (const re of forbidden) assert(!re.test(code), 'API interdite : ' + re);
  assert(/^function compute\(bars, inputs, hp, chart\)/m.test(SRC), 'compute(bars, inputs, hp, chart) attendu');
  assert(!/E&E|EXHAUSTION/.test(SRC), 'reste d un autre indicateur dans le script');
});

test('VWAP et σ de session = référence recalculée bougie par bougie', () => {
  const mod = load();
  const bars = nqBars(3200, 11, 60000, mod);
  const A = mod.analyze(bars, mod.readParams(NQ_CHART_1M));
  const ref = refSessionVwap(bars, mod, 18 * 60, 17 * 60);
  let checked = 0;
  for (let i = 0; i < bars.length; i++) {
    if (isNaN(ref.vw[i])) { assert(isNaN(A.vwap[i]), 'VWAP hors session ' + i); continue; }
    near(A.vwap[i], ref.vw[i], 1e-7, 'VWAP ' + i);
    near(A.sigma[i], ref.sd[i], 1e-6, 'sigma ' + i);
    checked++;
  }
  assert(checked > 3000);
  // les bandes affichées sont VWAP ± k·σ
  const out = mod.compute(bars, {}, { chart: NQ_CHART_1M }, NQ_CHART_1M);
  const b2 = out.plots.find(p => p.title === 'VWAP +2σ'), b3 = out.plots.find(p => p.title === 'VWAP −3σ');
  for (let i = 500; i < bars.length; i += 97) {
    if (b2.values[i] === null) continue;
    near(b2.values[i], ref.vw[i] + 2 * ref.sd[i], 1e-6, 'bande +2'); near(b3.values[i], ref.vw[i] - 3 * ref.sd[i], 1e-6, 'bande -3');
  }
});

test('Sessions : début à 18:00 New York en été et en hiver, RTH, fenêtre libre', () => {
  const mod = load();
  const P = mod.readParams(NQ_CHART_1M);
  const s1 = mod.sessionOf(Date.UTC(2026, 5, 1, 21, 59), P.sessionStartMin, P.sessionEndMin);
  const s2 = mod.sessionOf(Date.UTC(2026, 5, 1, 22, 0), P.sessionStartMin, P.sessionEndMin);
  assert(!s1.inSession && s2.inSession, 'maintenance 17:00-18:00 NY');
  near(s2.sessionStartUtc, Date.UTC(2026, 5, 1, 22, 0), 0, 'début été');
  const w = mod.sessionOf(Date.UTC(2026, 0, 12, 23, 0), P.sessionStartMin, P.sessionEndMin);
  near(w.sessionStartUtc, Date.UTC(2026, 0, 12, 23, 0), 0, 'début hiver');
  const modR = load({ 'vwap-session': 'rth' });
  const bars = nqBars(2000, 3, 60000, modR);
  const A = modR.analyze(bars, modR.readParams(NQ_CHART_1M));
  for (let i = 0; i < bars.length; i++) {
    const t = bars[i].time.getTime();
    const et = new Date(t + modR.usEasternOffsetMinutes(t) * 60000);
    const m = et.getUTCHours() * 60 + et.getUTCMinutes();
    assert((m >= 570 && m < 960) === !!A.inSess[i], 'RTH bougie ' + i);
  }
  assert(!confirmed(A).some(s => !A.inSess[s.i]), 'signal hors session');
  let err = '';
  try { load({ 'vwap-session': 'custom', 'vwap-debut-de-la-fenetre-libre-hh-mm-new-york': '25:00' }).readParams(NQ_CHART_1M); } catch (e) { err = e.message; }
  assert(/invalide/.test(err) && /ILIAN VWAP MR/.test(err), 'erreur heure invalide : ' + err);
});

test('ATR, EMA, ADX = formules de référence (Pine / Wilder)', () => {
  const mod = load();
  const bars = gcBars(1500, 5, 60000, mod);
  const A = mod.analyze(bars, mod.readParams(GC_CHART_1M));
  const atr = refAtr(bars, 14), emaF = refEma(bars.map(b => b.c), 20), emaS = refEma(bars.map(b => b.c), 50), adx = refAdx(bars, 14);
  for (let i = 0; i < bars.length; i++) {
    if (isNaN(atr[i])) assert(isNaN(A.atr[i]), 'ATR amorçage ' + i); else near(A.atr[i], atr[i], 1e-9, 'ATR ' + i);
    if (isNaN(emaF[i])) assert(isNaN(A.emaF[i]), 'EMA rapide amorçage ' + i); else near(A.emaF[i], emaF[i], 1e-9, 'EMA rapide ' + i);
    if (isNaN(emaS[i])) assert(isNaN(A.emaS[i]), 'EMA lente amorçage ' + i); else near(A.emaS[i], emaS[i], 1e-9, 'EMA lente ' + i);
    if (!isNaN(adx[i])) near(A.adx[i], adx[i], 1e-9, 'ADX ' + i);
  }
});

test('Écart à la VWAP, zones de surachat / survente et classes du score', () => {
  const mod = load();
  const P = mod.readParams(NQ_CHART_1M);
  const bars = nqBars(3000, 9, 60000, mod);
  const A = mod.analyze(bars, P);
  let floored = 0;
  for (let i = 0; i < bars.length; i++) {
    if (!isFinite(A.z[i])) continue;
    const s = A.atr[i] > 0 ? Math.max(A.sigma[i], 0.5 * A.atr[i]) : A.sigma[i];   // ATR pas encore amorcée : σ seul
    near(A.z[i], (bars[i].c - A.vwap[i]) / s, 1e-9, 'z ' + i);
    if (A.sigma[i] < 0.5 * A.atr[i]) floored++;
  }
  assert(floored > 0, 'le plancher de σ doit servir en début de session');
  assert(mod.levelOf(0.99, P) === 0 && mod.levelOf(1, P) === 1 && mod.levelOf(2, P) === 2 && mod.levelOf(3, P) === 3 && mod.levelOf(NaN, P) === 0, 'niveaux');
  assert(mod.zoneName(0, 1) === 'NEUTRAL' && mod.zoneName(1, -1) === 'STRETCHED DOWN' && mod.zoneName(2, 1) === 'OVERBOUGHT' &&
    mod.zoneName(2, -1) === 'OVERSOLD' && mod.zoneName(3, 1) === 'EXTREME OVERBOUGHT' && mod.zoneName(3, -1) === 'EXTREME OVERSOLD', 'zones');
  assert(mod.classOf(39, P) === 'NO SETUP' && mod.classOf(40, P) === 'WATCH' && mod.classOf(60, P) === 'POTENTIAL SETUP' &&
    mod.classOf(75, P) === 'STRONG SETUP' && mod.classOf(90, P) === 'HIGH CONFLUENCE', 'classes');
  let err = '';
  try { load({ zObos: 3.5 }).readParams(NQ_CHART_1M); } catch (e) { err = e.message; }
  assert(/croissants/.test(err), 'seuils non croissants');
});

test('Scénario SELL : rejet de +2σ, SETUP en formation, SELL à la clôture de la confirmation', () => {
  const mod = load();
  const sc = sellScenario(mod);
  const P = mod.readParams(NQ_CHART_1M);
  const A = mod.analyze(sc.bars, P);
  const sells = confirmed(A).filter(s => s.side === 'SELL');
  const s = sells.find(x => x.i === sc.C);
  assert(s, 'SELL attendu sur la bougie de confirmation ' + sc.C + ', obtenu ' + sells.map(x => x.i) +
    ' ; configurations : ' + JSON.stringify(A.setups.filter(x => x.r >= sc.R - 3 && x.r <= sc.C + 2)));
  assert(s.r === sc.R, 'bougie de rejet');
  assert(s.score >= 60 && s.level >= 2, 'score ' + s.score + ' niveau ' + s.level);
  const b = sc.bars;
  assert(s.entry === b[sc.C].c, 'entrée = clôture de la confirmation');
  assert(s.stop === b[sc.R].h + 4 * 0.25, 'stop = haut de la mèche + 4 ticks');
  assert(s.tp2 < s.tp1 && s.tp1 < s.entry && s.stop > s.entry, 'ordre des niveaux');
  near(s.tp2, Math.ceil(A.vwap[sc.C] / 0.25 - 1e-9) * 0.25, 1e-9, 'TARGET 2 = VWAP arrondie vers l entrée');
  near(s.tp1, Math.ceil((A.vwap[sc.C] + A.sigma[sc.C]) / 0.25 - 1e-9) * 0.25, 1e-9, 'TARGET 1 = bande +1σ arrondie vers l entrée');
  assert(s.tp1Name === 'band 1', 'nom de TARGET 1');
  assert(s.stopTicks === Math.round((s.stop - s.entry) / 0.25), 'stop en ticks');
  near(s.rr2, (s.entry - s.tp2) / (s.stop - s.entry), 1e-12, 'R/R TARGET 2');
  const c = s.comp;
  assert(c.pf.band && c.pf.pattern && c.volRatio >= 1.5 && c.volClimax, 'éléments du rejet ' + JSON.stringify(c.pf) + ' vol ' + c.volRatio);
  for (const k of ['dist', 'intensity', 'rejection', 'volume', 'structure']) assert(c[k] >= 0 && c[k] <= 1, 'composante ' + k);
  assert(c.delta === null, 'delta jamais simulé');
  const setup = A.setups.find(x => x.r === sc.R && x.d === 1);
  assert(setup && setup.status === 'CONFIRMED' && setup.end === sc.C, 'configuration confirmée ' + JSON.stringify(setup));
  assert(s.outcome && s.outcome.status === 'target', 'issue ' + JSON.stringify(s.outcome && s.outcome.status));
  assert(s.outcome.legs.length === 2 && s.outcome.legs[0].exit === s.tp1 && s.outcome.legs[1].exit === s.tp2, 'deux moitiés T1 puis T2');
  near(s.outcome.pts, ((s.entry - s.tp1) + (s.entry - s.tp2)) / 2, 1e-9, 'points gagnés');
  assert(A.alerts.some(a => a.type === 'SETUP' && a.i === sc.R) && A.alerts.some(a => a.type === 'SIGNAL' && a.i === sc.C), 'alertes SETUP et SIGNAL');
});

test('Configuration en formation puis confirmée : bougie par bougie, repères distincts', () => {
  const mod = load();
  const sc = sellScenario(mod);
  // 1) le rejet est la bougie en cours : configuration en formation, provisoire
  let out = mod.compute(sc.bars.slice(0, sc.R + 1), {}, { chart: NQ_CHART_1M }, NQ_CHART_1M);
  let m = out.markers.find(x => x.x === sc.R && /SETUP/.test(x.text || ''));
  assert(m && m.text === 'SELL SETUP 0/3 ?' && m.shape === 'triangle-down', 'repère SETUP provisoire : ' + JSON.stringify(out.markers.slice(-3)));
  assert(!out.labels.some(l => /^SELL/.test(l.text)), 'aucun signal avant la confirmation');
  // 2) rejet clos, rien de plus : SETUP en formation (1/3 sur la bougie suivante encore ouverte et neutre)
  const pause = sc.bars.slice(0, sc.R + 1).concat([Object.assign({}, sc.bars[sc.R + 1], { h: sc.bars[sc.R].c + 0.5, l: sc.bars[sc.R].c - 0.5, c: sc.bars[sc.R].c, o: sc.bars[sc.R].c })]);
  out = mod.compute(pause, {}, { chart: NQ_CHART_1M }, NQ_CHART_1M);
  m = out.markers.find(x => x.x === sc.R && /SETUP/.test(x.text || ''));
  assert(m && m.text === 'SELL SETUP 1/3', 'SETUP 1/3 : ' + JSON.stringify(m));
  assert(/SELL FORMING 1\/3/.test(rowValue(out.tables[0], 'Setup')), 'tableau : ' + rowValue(out.tables[0], 'Setup'));
  // 3) la confirmation est la bougie en cours : signal provisoire, configuration encore en formation
  out = mod.compute(sc.bars.slice(0, sc.C + 1), {}, { chart: NQ_CHART_1M }, NQ_CHART_1M);
  const lab = out.labels.find(l => l.x === sc.C);
  assert(lab && /^SELL \d+ \?$/.test(lab.text) && lab.anchor === 'up', 'étiquette provisoire : ' + JSON.stringify(lab));
  assert(out.markers.some(x => x.x === sc.R && /SELL SETUP 1\/3/.test(x.text || '')), 'SETUP toujours en formation');
  assert(/SELL CONFIRMING \?/.test(rowValue(out.tables[0], 'Setup')), 'tableau : ' + rowValue(out.tables[0], 'Setup'));
  assert(/provisional/.test(rowValue(out.tables[0], 'Signal')), 'ligne Signal provisoire');
  // 4) confirmation close : signal plein, rejet repéré sans texte, niveaux du trade
  out = mod.compute(sc.bars.slice(0, sc.C + 2), {}, { chart: NQ_CHART_1M }, NQ_CHART_1M);
  const lab2 = out.labels.find(l => l.x === sc.C);
  assert(lab2 && /^SELL \d+$/.test(lab2.text), 'étiquette confirmée : ' + JSON.stringify(lab2));
  const rm = out.markers.find(x => x.x === sc.R);
  assert(rm && rm.shape === 'triangle-down' && !rm.text, 'repère du rejet confirmé');
  assert(/SELL \d+ · confirmed 1 bar\(s\) ago/.test(rowValue(out.tables[0], 'Signal')), 'ligne Signal : ' + rowValue(out.tables[0], 'Signal'));
  assert(out.lines.length === 4 && out.labels.some(l => /^T1 band 1/.test(l.text)) && out.labels.some(l => /^T2 VWAP/.test(l.text)), 'lignes ENTRY / STOP / T1 / T2');
  assert(rowValue(out.tables[0], 'Target 1') && rowValue(out.tables[0], 'Target 2'), 'objectifs dans le tableau');
});

test('Miroir exact : BUY au même endroit, même score, niveaux symétriques', () => {
  const mod = load();
  const sc = sellScenario(mod);
  const B = 21000;
  const A1 = mod.analyze(sc.bars, mod.readParams(NQ_CHART_1M));
  const A2 = mod.analyze(mirrorBars(sc.bars, B), mod.readParams(NQ_CHART_1M));
  const s1 = confirmed(A1), s2 = confirmed(A2);
  assert(s1.length === s2.length && s1.length > 0, 'nombre de signaux ' + s1.length + ' / ' + s2.length);
  for (let k = 0; k < s1.length; k++) {
    assert(s1[k].i === s2[k].i && s1[k].score === s2[k].score && s1[k].side !== s2[k].side, 'signal ' + k);
    near(s2[k].stop, 2 * B - s1[k].stop, 1e-9, 'stop miroir'); near(s2[k].tp1, 2 * B - s1[k].tp1, 1e-9, 'T1 miroir');
    near(s2[k].tp2, 2 * B - s1[k].tp2, 1e-9, 'T2 miroir');
  }
  const bars = nqBars(4000, 21, 60000, mod);
  const R1 = mod.analyze(bars, mod.readParams(NQ_CHART_1M));
  const R2 = mod.analyze(mirrorBars(bars, 21000), mod.readParams(NQ_CHART_1M));
  let diff = 0;
  for (let i = 0; i < bars.length; i++) {
    const a = R1.sides[0].score[i], b = R2.sides[1].score[i];
    if (!(isNaN(a) && isNaN(b)) && a !== b) diff++;
  }
  assert(diff <= 2, 'scores miroirs différents sur ' + diff + ' bougies');
  const k1 = confirmed(R1).map(s => s.i + (s.side === 'SELL' ? 'S' : 'B')).join(',');
  const k2 = confirmed(R2).map(s => s.i + (s.side === 'SELL' ? 'B' : 'S')).join(',');
  assert(k1 === k2, 'signaux miroirs');
});

test('Invalidation et expiration : nouveau plus haut, ou pas de confirmation à temps', () => {
  const mod = load();
  const sc = sellScenario(mod, { invalidate: true });
  const A = mod.analyze(sc.bars, mod.readParams(NQ_CHART_1M));
  const st = A.setups.find(x => x.r === sc.R && x.d === 1);
  assert(st && st.status === 'INVALIDATED' && st.end === sc.C, 'invalidation attendue ' + JSON.stringify(st));
  assert(!confirmed(A).some(s => s.i === sc.C && s.side === 'SELL'), 'pas de SELL sur la bougie invalidante');
  // deux bougies d'attente : confirmée à R+3 avec 3 bougies permises, expirée avec 2
  const sd = sellScenario(mod, { delay: 2 });
  const A3 = mod.analyze(sd.bars, mod.readParams(NQ_CHART_1M));
  assert(confirmed(A3).some(s => s.i === sd.R + 3 && s.r === sd.R && s.side === 'SELL'), 'SELL à R+3');
  const mod2 = load({ confirmBars: 2 });
  const A2 = mod2.analyze(sd.bars, mod2.readParams(NQ_CHART_1M));
  const st2 = A2.setups.find(x => x.r === sd.R && x.d === 1);
  assert(st2 && st2.status === 'EXPIRED' && st2.end === sd.R + 3, 'expiration attendue ' + JSON.stringify(st2));
  assert(!confirmed(A2).some(s => s.r === sd.R), 'aucun signal sur un rejet expiré');
});

test('Modes de confirmation : cassure, retournement, clôture, aucun ; extension insuffisante', () => {
  const sc = sellScenario(load());
  for (const [mode, at] of [['break', sc.C], ['reversal', sc.C], ['close', sc.C], ['none', sc.R]]) {
    const mod = load({ 'confirmation-bougie-de-retournement': mode });
    const A = mod.analyze(sc.bars, mod.readParams(NQ_CHART_1M));
    assert(confirmed(A).some(s => s.i === at && s.r === sc.R && s.side === 'SELL'), mode + ' : SELL attendu en ' + at);
  }
  // cassure exigée : une bougie qui clôture sous la clôture du rejet mais au-dessus de son bas ne confirme pas
  const b = sc.bars.map(x => Object.assign({}, x));
  b[sc.C].c = b[sc.R].c - 0.5; b[sc.C].l = Math.min(b[sc.C].l, b[sc.C].c); b[sc.C].l = b[sc.R].l + 0.25;
  const modB = load(), modC = load({ 'confirmation-bougie-de-retournement': 'close' });
  assert(!confirmed(modB.analyze(b, modB.readParams(NQ_CHART_1M))).some(s => s.i === sc.C), 'cassure non atteinte');
  assert(confirmed(modC.analyze(b, modC.readParams(NQ_CHART_1M))).some(s => s.i === sc.C), 'clôture suffisante en mode clôture');
  const mod2 = load({ 'signal-extension-minimale-obligatoire': 'extreme', zExtreme: 9 });
  const A2 = mod2.analyze(sc.bars, mod2.readParams(NQ_CHART_1M));
  assert(!confirmed(A2).some(s => s.side === 'SELL' && s.i >= sc.R && s.i <= sc.C), 'aucun SELL attendu');
  assert(!A2.setups.some(x => x.r === sc.R), 'pas de configuration sous l extension minimale');
});

test('Filtre de tendance : "bloquer" refuse le SELL dans une forte hausse, "pénaliser" baisse le score', () => {
  const sc = sellScenario(load());
  const easy = { adxTrend: 1, vwapSlopeAtr: 0 };   // conditions de forte hausse faciles à réunir pendant la poussée
  const modB = load(Object.assign({ 'tendance-filtre': 'block' }, easy, { 'confirmation-bougie-de-retournement': 'none' }));
  const AB = modB.analyze(sc.bars, modB.readParams(NQ_CHART_1M));
  assert(AB.phase[sc.R] === 2, 'phase attendue : forte hausse, obtenu ' + AB.phase[sc.R]);
  assert(!confirmed(AB).some(s => s.i === sc.R), 'SELL bloqué attendu');
  const st = AB.setups.find(x => x.r === sc.R);
  assert(st && st.status === 'FILTERED' && st.reason === 'blocked by trend', 'raison du refus ' + JSON.stringify(st));
  const modP = load(Object.assign({ 'tendance-filtre': 'penalize', 'confirmation-bougie-de-retournement': 'none' }, easy));
  const modO = load({ 'tendance-filtre': 'off', 'confirmation-bougie-de-retournement': 'none' });
  const AP = modP.analyze(sc.bars, modP.readParams(NQ_CHART_1M));
  const AO = modO.analyze(sc.bars, modO.readParams(NQ_CHART_1M));
  const sP = AP.sides[0].score[sc.R], sO = AO.sides[0].score[sc.R];
  assert(sP === Math.max(0, sO - 25), 'pénalité de 25 points attendue : ' + sP + ' vs ' + sO);
  // "toute tendance" bloque aussi une tendance simple
  const modA = load(Object.assign({ 'tendance-bloquer-contre': 'any', 'confirmation-bougie-de-retournement': 'none' }, easy));
  assert(!confirmed(modA.analyze(sc.bars, modA.readParams(NQ_CHART_1M))).some(s => s.i === sc.R), 'bloqué en mode toute tendance');
});

test('Score : normalisation, delta exclu ou compté à 0, pénalité, score nul hors extension', () => {
  const mod = load();
  const P = mod.readParams(NQ_CHART_1M);
  const all1 = { dist: 1, intensity: 1, rejection: 1, volume: 1, structure: 1, penalty: 0 };
  assert(mod.totalScore(all1, P) === 100, 'tout à 1 -> 100');
  const P2 = Object.assign({}, P, { deltaExclude: false });
  assert(mod.totalScore(all1, P2) === 90, 'delta compté à 0 -> 90 : ' + mod.totalScore(all1, P2));
  const half = { dist: 0.5, intensity: 0.5, rejection: 0.5, volume: 0.5, structure: 0.5, penalty: 0 };
  assert(mod.totalScore(half, P) === 50, 'moitié -> 50');
  assert(mod.totalScore(Object.assign({}, half, { penalty: 60 }), P) === 0, 'jamais négatif');
  const onlyDist = { dist: 1, intensity: 0, rejection: 0, volume: 0, structure: 0, penalty: 0 };
  assert(mod.totalScore(onlyDist, P) === Math.round(100 * 20 / 90), 'poids de la distance');
  const P3 = Object.assign({}, P, { wInt: 0, wRej: 0, wVol: 0, wStruct: 0 });
  assert(mod.totalScore(onlyDist, P3) === 100, 'poids nuls ignorés');
  // sur une marche aléatoire : scores entiers 0..100, nuls sans extension dans la fenêtre
  const bars = nqBars(5000, 17, 60000, mod);
  const A = mod.analyze(bars, P);
  for (const S of A.sides) for (let i = 0; i < bars.length; i++) {
    const s = S.score[i];
    if (isNaN(s)) continue;
    assert(Number.isInteger(s) && s >= 0 && s <= 100, 'score ' + s);
    const lo = Math.max(A.sessFirst[i], i - P.extLookback + 1);
    let mx = -Infinity;
    for (let k = lo; k <= i; k++) mx = Math.max(mx, S.zExt[k]);
    if (mx < P.zStretch) assert(s === 0, 'score non nul sans extension');
  }
  for (const s of confirmed(A)) for (const k of ['dist', 'intensity', 'rejection', 'volume', 'structure']) {
    assert(s.comp[k] >= 0 && s.comp[k] <= 1, 'composante ' + k + ' = ' + s.comp[k]);
  }
});

test('Invariance : translation et changement d échelle des prix ne changent pas les scores', () => {
  const mod = load();
  const bars = nqBars(3000, 33, 60000, mod);
  const base = mod.analyze(bars, mod.readParams(NQ_CHART_1M));
  const shifted = bars.map(b => ({ time: b.time, o: b.o + 1000, h: b.h + 1000, l: b.l + 1000, c: b.c + 1000, v: b.v }));
  const scaled = bars.map(b => ({ time: b.time, o: b.o * 2, h: b.h * 2, l: b.l * 2, c: b.c * 2, v: b.v }));
  const As = mod.analyze(shifted, mod.readParams(NQ_CHART_1M));
  const Ak = mod.analyze(scaled, mod.readParams(Object.assign({}, NQ_CHART_1M, { tickSize: 0.5 })));
  for (const X of [As, Ak]) {
    let diff = 0;
    for (let i = 0; i < bars.length; i++) for (let k = 0; k < 2; k++) {
      const a = base.sides[k].score[i], b = X.sides[k].score[i];
      if (!(isNaN(a) && isNaN(b)) && a !== b) diff++;
    }
    assert(diff <= 2, 'scores différents sur ' + diff + ' bougies');
  }
});

test('Pas de repaint : chaque préfixe donne les mêmes signaux confirmés, scores et configurations', () => {
  const mod = load({ minRR: 0.5, signalMinScore: 50 });
  const bars = nqBars(2600, 44, 60000, mod);
  const P = mod.readParams(NQ_CHART_1M);
  const full = mod.analyze(bars, P);
  const fullSig = confirmed(full);
  assert(fullSig.length >= 5, 'pas assez de signaux pour le test : ' + fullSig.length);
  const cuts = [];
  for (const s of fullSig.slice(0, 12)) cuts.push(s.r + 1, s.i, s.i + 1, s.i + 2, s.i + 3);
  for (let k = 300; k < bars.length; k += 211) cuts.push(k);
  const setupKey = x => x.r + ':' + x.d;
  const fullSetups = new Map(full.setups.map(x => [setupKey(x), x]));
  for (const k of cuts) {
    if (k > bars.length) continue;
    const A = mod.analyze(bars.slice(0, k), P);
    const exp = fullSig.filter(s => s.i <= k - 2).map(sigKey).join('|');
    const got = confirmed(A).map(sigKey).join('|');
    assert(exp === got, 'signaux confirmés différents pour le préfixe ' + k);
    for (let i = 0; i < k - 1; i++) for (let sd = 0; sd < 2; sd++) {
      const a = A.sides[sd].score[i], b = full.sides[sd].score[i];
      assert((isNaN(a) && isNaN(b)) || a === b, 'score changé bougie ' + i + ' préfixe ' + k);
    }
    // la dernière bougie (en cours) : un signal provisoire = la décision qui sera confirmée
    const prov = A.signals.filter(s => s.provisional).map(s => s.i + ':' + s.side + ':' + s.score).join('|');
    const fin = fullSig.filter(s => s.i === k - 1).map(s => s.i + ':' + s.side + ':' + s.score).join('|');
    assert(prov === fin, 'provisoire ' + prov + ' / final ' + fin + ' (préfixe ' + k + ')');
    // configurations : une issue tranchée sur une bougie close ne change plus ; une configuration
    // encore en formation n'a pas d'issue avant la fin du préfixe dans l'historique complet
    for (const x of A.setups) {
      if (x.live) continue;
      const f = fullSetups.get(setupKey(x));
      assert(f, 'configuration inconnue de l historique complet : ' + setupKey(x));
      if (x.status === 'FORMING') assert(f.end === -1 || f.end >= k - 1, 'configuration tranchée trop tôt ' + setupKey(x));
      else assert(x.status === f.status && x.end === f.end, 'issue de configuration changée ' + setupKey(x) + ' ' + x.status + '/' + f.status);
    }
  }
});

test('Bougie en cours modifiée : les signaux confirmés ne bougent pas', () => {
  const mod = load({ minRR: 0.5, signalMinScore: 50 });
  const bars = nqBars(2600, 44, 60000, mod);
  const P = mod.readParams(NQ_CHART_1M);
  const full = mod.analyze(bars, P);
  const target = confirmed(full)[3];
  const k = target.i + 1;
  const r = rng(99);
  for (let t = 0; t < 30; t++) {
    const pre = bars.slice(0, k);
    const last = Object.assign({}, bars[k]);
    const o = last.o, c = roundTo(o + (r() - 0.5) * 30, 0.25);
    last.c = c; last.h = Math.max(o, c) + roundTo(r() * 10, 0.25); last.l = Math.min(o, c) - roundTo(r() * 10, 0.25);
    last.v = Math.round(r() * 3000);
    pre.push(last);
    const A = mod.analyze(pre, P);
    const got = confirmed(A).filter(s => s.i <= k - 1).map(sigKey).join('|');
    const exp = full.signals.filter(s => s.i <= k - 1).map(sigKey).join('|');
    assert(got === exp, 'signal confirmé modifié par la bougie en cours');
    assert(A.signals.every(s => s.i < k || s.provisional), 'signal de la bougie en cours non marqué provisoire');
    assert(A.setups.every(x => x.r < k || x.status === 'FORMING'), 'configuration de la bougie en cours tranchée');
  }
});

test('Dernière bougie : "horloge" la considère close quand son heure de fin est passée', () => {
  const sc = sellScenario(load());
  const bars = sc.bars.slice(0, sc.C + 1);   // la confirmation est la dernière bougie
  const modO = load();
  const AO = modO.analyze(bars, modO.readParams(NQ_CHART_1M));
  assert(AO.signals.some(s => s.i === sc.C && s.provisional), 'provisoire en mode "en cours"');
  const modC = load({ 'general-derniere-bougie': 'clock' });
  const AC = modC.analyze(bars, modC.readParams(NQ_CHART_1M));   // dates de 2026 passées : bougie close
  assert(AC.signals.some(s => s.i === sc.C && !s.provisional), 'confirmé en mode horloge');
});

test('Sorties évaluées : moitié à T1 puis stop à l entrée, stop d abord, écart, fin de session, durée', () => {
  const mod = load();
  const P = Object.assign(mod.readParams(NQ_CHART_1M), { evalTarget: 'split', evalMaxBars: 10, commission: 0, slippageTicks: 0 });
  const sig = { i: 0, d: 1, entry: 100, stop: 105, tp1: 95, tp2: 90, risk: 5 };
  // T1 touché, puis retour à l'entrée : +5 et 0 -> +2,5
  let A = fakeSeries([[100, 100, 100, 100], [99, 99, 94.5, 96], [99, 100.5, 98, 100]]);
  let o = mod.evaluateOutcome(A, P, sig);
  assert(o.legs[0].how === 'target' && o.legs[1].how === 'stop' && o.legs[1].exit === 100, 'jambes ' + JSON.stringify(o.legs));
  near(o.pts, 2.5, 1e-12, 'points'); near(o.r, 0.5, 1e-12, 'R');
  // T1 et T2 dans la même bougie : +5 et +10
  A = fakeSeries([[100, 100, 100, 100], [99, 99, 89, 90]]);
  o = mod.evaluateOutcome(A, P, sig);
  near(o.pts, 7.5, 1e-12, 'T1 et T2 même bougie');
  // stop et T1 dans la même bougie : stop d'abord (prudent)
  A = fakeSeries([[100, 100, 100, 100], [100, 105, 89, 92]]);
  o = mod.evaluateOutcome(A, P, sig);
  assert(o.status === 'stop', 'stop d abord'); near(o.pts, -5, 1e-12, 'perte = risque');
  // ouverture au-delà du stop : sortie à l'ouverture
  A = fakeSeries([[100, 100, 100, 100], [107, 108, 106, 107]]);
  o = mod.evaluateOutcome(A, P, sig);
  near(o.pts, -7, 1e-12, 'écart d ouverture');
  // fin de session : sortie à la dernière clôture de la session
  A = fakeSeries([[100, 100, 100, 100], [99, 101, 97, 98], [97, 98, 80, 85]], [0, 0, 1]);
  o = mod.evaluateOutcome(A, P, sig);
  assert(o.status === 'session' && o.exit === 98, 'fin de session ' + JSON.stringify(o));
  // durée maximale
  const P2 = Object.assign({}, P, { evalMaxBars: 1 });
  A = fakeSeries([[100, 100, 100, 100], [99, 101, 97, 98], [97, 98, 80, 85]]);
  o = mod.evaluateOutcome(A, P2, sig);
  assert(o.status === 'time' && o.exit === 98, 'durée ' + JSON.stringify(o));
  // pas encore résolu sur les bougies closes
  A = fakeSeries([[100, 100, 100, 100], [99, 101, 97, 98]]);
  assert(mod.evaluateOutcome(A, P, sig).status === 'open', 'ouvert');
  // tout à T1 / tout à T2
  A = fakeSeries([[100, 100, 100, 100], [99, 99, 94.5, 96], [99, 100.5, 98, 100]]);
  near(mod.evaluateOutcome(A, Object.assign({}, P, { evalTarget: 'tp1' }), sig).pts, 5, 1e-12, 'T1');
  assert(mod.evaluateOutcome(A, Object.assign({}, P, { evalTarget: 'tp2' }), sig).status === 'open', 'T2 pas atteint');
});

test('Statistiques : PF, espérance, drawdown, coûts, sorties T1 / T2 sur le scénario', () => {
  const mod = load();
  const a = mod.newAgg();
  const outs = [{ pts: 10, r: 2, net: 190 }, { pts: -5, r: -1, net: -110 }, { pts: -5, r: -1, net: -110 }, { pts: 4, r: 0.8, net: 70 }];
  for (const o of outs) mod.addAgg(a, o);
  assert(a.n === 4 && a.wins === 2, 'compte');
  near(mod.profitFactor(a.gw, a.gl), 14 / 10, 1e-12, 'PF');
  near(a.sumR / a.n, 0.8 / 4, 1e-12, 'espérance R');
  near(a.ddR, 2, 1e-12, 'drawdown R');
  near(a.ddNet, 220, 1e-12, 'drawdown $');
  assert(mod.profitFactor(5, 0) === Infinity, 'PF sans perte');
  // coûts : 1 tick de glissement par côté sur NQ = 2 x 0.25 x 20 = 10 $ ; commission 4.5 $
  const modC = load({ commission: 4.5, slippageTicks: 1 });
  const sc = sellScenario(modC);
  const A = modC.analyze(sc.bars, modC.readParams(NQ_CHART_1M));
  const s = confirmed(A).find(x => x.i === sc.C);
  near(s.outcome.net, s.outcome.pts * 20 - 4.5 - 10, 1e-9, 'net');
  for (const [mode, pts] of [['tp1', s.entry - s.tp1], ['tp2', s.entry - s.tp2]]) {
    const m = load({ 'stats-sortie-evaluee': mode });
    const x = confirmed(m.analyze(sc.bars, m.readParams(NQ_CHART_1M))).find(y => y.i === sc.C);
    assert(x.outcome.status === 'target', mode); near(x.outcome.pts, pts, 1e-9, mode + ' points');
  }
  const sc2 = sellScenario(mod, { noReturn: true });
  const A2 = mod.analyze(sc2.bars, mod.readParams(NQ_CHART_1M));
  const s2 = confirmed(A2).find(x => x.i === sc2.C);
  assert(s2 && ['stop', 'time', 'session'].indexOf(s2.outcome.status) >= 0, 'issue ' + (s2 && s2.outcome.status));
  assert(s2.outcome.pts <= 0, 'pas de gain sans retour');
  assert(A2.stats.all.n === confirmed(A2).filter(x => x.outcome.status !== 'open').length, 'comptage');
});

test('TARGET 1 : bande intermédiaire ±1, première bande vers la VWAP, mi-chemin', () => {
  const mk = (mode) => { const m = load({ 'objectifs-target-1': mode }); return { m, P: m.readParams(NQ_CHART_1M) }; };
  // VWAP 100, σ 10 ; SELL entrée 125 (entre +2σ et +3σ), rejet au plus haut 140
  const A = { H: [140, 128], L: [118, 124], C: [130, 125], vwap: [100, 100], sigma: [10, 10] };
  let { m, P } = mk('inner');
  let lv = m.tradeLevels(A, P, 1, 1, 0);
  assert(lv.tp1 === 110 && lv.tp1Name === 'band 1' && lv.tp2 === 100, 'inner ' + JSON.stringify(lv));
  assert(lv.stop === 141 && lv.stopTicks === 64, 'stop = plus haut + 4 ticks : ' + lv.stop);
  ({ m, P } = mk('next'));
  lv = m.tradeLevels(A, P, 1, 1, 0);
  assert(lv.tp1 === 120 && lv.tp1Name === 'band 2', 'next ' + JSON.stringify(lv));
  ({ m, P } = mk('mid'));
  lv = m.tradeLevels(A, P, 1, 1, 0);
  assert(lv.tp1 === 112.5 && lv.tp1Name === 'mid', 'mid ' + JSON.stringify(lv));
  // entrée déjà en deçà de +1σ : mi-chemin
  ({ m, P } = mk('inner'));
  const B = { H: [140, 108], L: [118, 104], C: [130, 105], vwap: [100, 100], sigma: [10, 10] };
  lv = m.tradeLevels(B, P, 1, 1, 0);
  assert(lv.tp1Name === 'mid' && lv.tp1 === 102.5, 'mi-chemin ' + JSON.stringify(lv));
  // entrée du mauvais côté de la VWAP : pas de trade
  const Cc = { H: [140, 101], L: [118, 98], C: [130, 99], vwap: [100, 100], sigma: [10, 10] };
  assert(m.tradeLevels(Cc, P, 1, 1, 0) === null, 'pas de place jusqu à la VWAP');
  // BUY symétrique et arrondi prudent au tick
  const D = { H: [82, 76], L: [60, 74], C: [70, 75.1], vwap: [100.1, 100.1], sigma: [10, 10] };
  lv = m.tradeLevels(D, P, -1, 1, 0);
  assert(lv.tp1 === 90 && lv.tp2 === 100 && lv.stop === 59, 'BUY ' + JSON.stringify(lv));
});

test('Instrument : préréglages auto, micro, tick du graphique prioritaire, générique', () => {
  const mod = load();
  let P = mod.readParams({ symbol: 'MNQZ6', tickSize: null, pointValue: null });
  assert(P.instrument.presetName === 'MNQ (auto)' && P.instrument.tick === 0.25 && P.instrument.pointValue === 2, 'MNQ');
  P = mod.readParams({ symbol: 'GCG7', tickSize: 0.1, pointValue: 100 });
  assert(P.instrument.presetName === 'GC (auto)' && P.instrument.stopBuffer === 3 && P.instrument.tickSource === 'chart', 'GC');
  P = mod.readParams({ symbol: 'MGCJ7' });
  assert(P.instrument.pointValue === 10 && P.decimals === 1, 'MGC');
  P = mod.readParams({ symbol: 'CME:NQH7', tickSize: 0.25, pointValue: 20 });
  assert(P.instrument.presetName === 'NQ (auto)', 'préfixe de bourse');
  P = mod.readParams({ symbol: 'BTCUSD', tickSize: 0.5 });
  assert(P.instrument.presetName === 'generic' && P.instrument.tick === 0.5 && P.instrument.stopBuffer === 4, 'générique');
  P = load({ 'general-prereglage-instrument': 'manual', manualStopBuffer: 9 }).readParams({ symbol: 'NQZ6', tickSize: 0.25 });
  assert(P.instrument.stopBuffer === 9 && P.instrument.presetName === 'manual', 'manuel');
});

test('Formes du temps : Date, millisecondes et secondes ; volume absent et bandes invalides -> erreur', () => {
  const mod = load();
  const bars = gcBars(1200, 8, 60000, mod);
  const P = mod.readParams(GC_CHART_1M);
  const a = mod.analyze(bars, P);
  const b = mod.analyze(bars.map(x => Object.assign({}, x, { time: x.time.getTime() })), P);
  const c = mod.analyze(bars.map(x => Object.assign({}, x, { time: x.time.getTime() / 1000 })), P);
  for (let i = 0; i < bars.length; i++) {
    assert((isNaN(a.vwap[i]) && isNaN(b.vwap[i])) || a.vwap[i] === b.vwap[i], 'ms');
    assert((isNaN(a.vwap[i]) && isNaN(c.vwap[i])) || a.vwap[i] === c.vwap[i], 's');
  }
  let err = '';
  try { mod.analyze(bars.map(x => ({ time: x.time, o: x.o, h: x.h, l: x.l, c: x.c })), P); } catch (e) { err = e.message; }
  assert(/volume/.test(err), 'erreur volume');
  err = '';
  try { load({ band2: 0.5 }).readParams(NQ_CHART_1M); } catch (e) { err = e.message; }
  assert(/croissants/.test(err), 'bandes non croissantes');
  assert(load().compute([], {}, {}, null).plots.length === 0, 'aucune bougie');
});

test('Sorties compute() : NQ / GC en 1 et 5 min, graphique, oscillateur et scores, limites Hyperprop', () => {
  const cases = [
    ['NQ 1m', nqBars, 60000, NQ_CHART_1M, 20000], ['NQ 5m', nqBars, 300000, NQ_CHART_5M, 5000],
    ['GC 1m', gcBars, 60000, GC_CHART_1M, 20000], ['GC 5m', gcBars, 300000, GC_CHART_5M, 5000],
  ];
  for (const [name, gen, period, chart, count] of cases) {
    const mod = load();
    const bars = gen(count, 77, period, mod);
    const out = mod.compute(bars, {}, { chart }, chart);
    checkOutput(out, bars.length, name);
    assert(out.plots.length === 7, name + ' 7 courbes');
    assert(out.plots.map(p => p.style).join(',') === 'line,dotted,dotted,line,line,line,line', name + ' styles des bandes');
    assert(out.tables.length === 2, name + ' tableau + stats');
    const A = mod.analyze(bars, mod.readParams(chart));
    const perDay = confirmed(A).length / (count * period / 86400000);
    assert(perDay > 0.2 && perDay < 20, name + ' signaux par jour : ' + perDay.toFixed(1));
    assert(A.setups.some(x => x.status === 'CONFIRMED') && A.setups.some(x => x.status === 'INVALIDATED'), name + ' issues des configurations');
    const outO = load({ 'general-affichage': 'oscillator' }).compute(bars, {}, { chart }, chart);
    checkOutput(outO, bars.length, name + ' oscillateur');
    assert(outO.plots.length === 1 && outO.plots[0].style === 'histogram' && outO.boxes.length === 4 && outO.guides.length === 7, name + ' oscillateur');
    assert(outO.markers.length === confirmed(A).length, name + ' repères de l oscillateur');
    const outS = load({ 'general-affichage': 'scores' }).compute(bars, {}, { chart }, chart);
    checkOutput(outS, bars.length, name + ' scores');
    assert(outS.range.min === 0 && outS.range.max === 100 && outS.plots.length === 2, name + ' volet');
    const outM = load({ 'general-affichage': 'scores', 'volet-scores': 'mirror' }).compute(bars, {}, { chart }, chart);
    checkOutput(outM, bars.length, name + ' miroir');
    for (const v of outM.plots[1].values) assert(v === null || v <= 0, 'miroir : SELL négatif');
    const st = A.stats.all;
    console.log('    ' + name + ' : ' + bars.length + ' bougies, ' + confirmed(A).length + ' signaux (' + perDay.toFixed(1) + '/jour), ' +
      st.n + ' évalués, gain ' + (st.n ? (100 * st.wins / st.n).toFixed(1) : '—') + ' %, E ' +
      (st.n ? (st.sumR / st.n).toFixed(3) : '—') + ' R (données synthétiques : aucune conclusion de performance)');
  }
});

test('Réglages d affichage : zones, lignes, repères, tableau complet, masquages', () => {
  const mod = load({ 'zones-remplissage': 'all', zoneBars: 100, 'objectifs-lignes-du-trade': 'all',
    'reperes-configurations-echouees-invalidees-expirees-filtrees': true, 'alertes-reperes-sur-le-graphique': true,
    'tableau-contenu': 'full', 'stats-afficher': false, 'reperes-texte-des-signaux': 'full' });
  const bars = nqBars(3000, 12, 60000, mod);
  const out = mod.compute(bars, {}, { chart: NQ_CHART_1M }, NQ_CHART_1M);
  checkOutput(out, bars.length, 'réglages');
  assert(out.boxes.length <= 400 && out.boxes.length > 200, 'zones 1 à 3 : ' + out.boxes.length);
  assert(out.boxes[0].x1 > out.boxes[out.boxes.length - 1].x1, 'boîtes de la plus récente à la plus ancienne');
  assert(out.tables.length === 1, 'stats masquées');
  assert(out.lines.length > 4 && out.lines.length <= 80, 'lignes de 20 signaux : ' + out.lines.length);
  assert(out.markers.some(m => m.shape === 'circle' && /INVALID|EXPIRED|FILTERED/.test(m.text)), 'configurations échouées');
  assert(out.markers.some(m => m.shape === 'square'), 'repères d alerte');
  assert(out.labels.some(l => / · (WATCH|POTENTIAL SETUP|STRONG SETUP|HIGH CONFLUENCE|NO SETUP)$/.test(l.text)), 'classe dans l étiquette');
  for (const k of ['Breakdown', 'Volume', 'Structure', 'ADX', 'Delta']) assert(rowValue(out.tables[0], k) !== undefined, 'ligne ' + k);
  assert(/N\/A/.test(rowValue(out.tables[0], 'Delta')), 'delta indisponible affiché');
  const off = load({ 'zones-remplissage': 'off', 'vwap-afficher-la-vwap': false, 'bandes-3-afficher': false, 'tableau-afficher': false,
    'objectifs-lignes-du-trade': 'off', 'reperes-configuration-en-formation-setup': false, 'reperes-bougie-de-rejet-des-signaux-confirmes': false });
  const out2 = off.compute(bars, {}, { chart: NQ_CHART_1M }, NQ_CHART_1M);
  assert(out2.boxes.length === 0 && out2.plots.length === 4 && out2.lines.length === 0 && out2.tables.length === 1, 'masquage');
  assert(out2.markers.length === 0, 'aucun repère de configuration');
  const minimal = load({ 'reperes-texte-des-signaux': 'minimal' }).compute(bars, {}, { chart: NQ_CHART_1M }, NQ_CHART_1M);
  assert(minimal.labels.filter(l => l.anchor !== 'right').every(l => /^(BUY|SELL)( \?)?$/.test(l.text)), 'étiquettes minimales');
  const styled = load({ 'bandes-2-style': 'dashed', band2Width: 3, 'bandes-2-couleur-haute': '#123456' }).compute(bars, {}, { chart: NQ_CHART_1M }, NQ_CHART_1M);
  const p2 = styled.plots.find(p => p.title === 'VWAP +2σ');
  assert(p2.style === 'dashed' && p2.width === 3 && p2.color === '#123456', 'style, épaisseur et couleur de bande');
});

test('Alertes : une fois par extension, jamais pendant l échauffement de session', () => {
  const mod = load({ 'alertes-score-au-dessus-du-seuil': true });
  const bars = nqBars(6000, 5, 60000, mod);
  const P = mod.readParams(NQ_CHART_1M);
  const A = mod.analyze(bars, P);
  const seen = new Map();
  for (const a of A.alerts) {
    assert((A.T[a.i] - A.sessStartUtc[a.i]) / 60000 >= P.minSessionMinutes || a.type === 'SIGNAL', 'alerte pendant l échauffement');
    if (a.type !== 'BAND2' && a.type !== 'BAND3' && a.type !== 'SCORE') continue;
    const k = a.type + a.d;
    if (seen.has(k)) {
      const j = seen.get(k);
      let back = false;
      for (let x = j; x <= a.i; x++) if (A.sides[a.d > 0 ? 0 : 1].zC[x] <= 0 || A.isStart[x] || !A.inSess[x]) back = true;
      assert(back, 'alerte répétée sans retour à la VWAP : ' + a.type + ' ' + j + ' -> ' + a.i);
    }
    seen.set(k, a.i);
  }
  for (const t of ['BAND2', 'BAND3', 'SETUP', 'SIGNAL', 'SCORE']) assert(A.alerts.some(a => a.type === t), 'aucune alerte ' + t);
  assert(A.alerts.filter(a => a.type === 'SIGNAL').length === confirmed(A).length, 'une alerte par signal confirmé');
});

test('Absence d anticipation : sur une marche aléatoire pure, aucune espérance positive', () => {
  // Sur une martingale, aucune règle causale ne peut gagner en moyenne. Une espérance
  // nettement positive trahirait une lecture du futur (et les règles prudentes de
  // l'évaluation, stop d'abord, la tirent plutôt vers le bas).
  for (const target of ['tp2', 'split']) {
    const mod = load({ minRR: 0, signalMinScore: 45, 'stats-sortie-evaluee': target });
    const rs = [];
    for (const seed of [101, 202, 303, 404, 505, 606]) {
      const bars = nqBars(15000, seed, 60000, mod, { meanRev: 0 });
      const A = mod.analyze(bars, mod.readParams(NQ_CHART_1M));
      for (const s of confirmed(A)) if (s.outcome && s.outcome.status !== 'open') rs.push(s.outcome.r);
    }
    const m = rs.reduce((a, b) => a + b, 0) / rs.length;
    const sd = Math.sqrt(rs.reduce((a, b) => a + (b - m) * (b - m), 0) / (rs.length - 1));
    const se = sd / Math.sqrt(rs.length);
    console.log('    ' + target + ' : ' + rs.length + ' trades, espérance ' + m.toFixed(3) + ' R, erreur type ' + se.toFixed(3));
    assert(rs.length > 200, 'échantillon trop petit : ' + rs.length);
    assert(m < 2.5 * se, 'espérance positive suspecte : ' + m.toFixed(3) + ' R');
  }
});

test('Performance : 20 000 et 60 000 bougies 1 min bien sous le budget de 5 000 ms', () => {
  const mod = load();
  for (const count of [20000, 60000]) {
    const bars = nqBars(count, 3, 60000, mod);
    const t0 = Date.now();
    mod.compute(bars, {}, { chart: NQ_CHART_1M }, NQ_CHART_1M);
    const ms = Date.now() - t0;
    console.log('    ' + count + ' bougies : ' + ms + ' ms');
    assert(ms < 2500, 'trop lent : ' + ms + ' ms');
  }
});

// ---------------------------------------------------------------- exécution
let ok = 0, ko = 0;
for (const t of tests) {
  try { t.fn(); ok++; console.log('OK   ' + t.name); }
  catch (e) { ko++; console.log('ÉCHEC ' + t.name + '\n     ' + (e && e.stack ? e.stack.split('\n').slice(0, 3).join('\n     ') : e)); }
}
console.log('\n' + ok + ' réussis, ' + ko + ' en échec');
process.exit(ko ? 1 : 0);
