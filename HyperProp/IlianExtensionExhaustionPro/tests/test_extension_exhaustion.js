// =============================================================================
//  Tests hors plateforme de ILIAN EXTENSION & EXHAUSTION PRO (Node.js, sans dépendance)
//  Lancer : node HyperProp/IlianExtensionExhaustionPro/tests/test_extension_exhaustion.js
//
//  Le script est chargé tel quel ; "input" et "request" sont simulés comme le
//  documente Hyperprop (chaque déclaration renvoie la valeur en vigueur).
//  Les bougies ont la forme documentée : { time: Date, o, h, l, c, v }.
// =============================================================================
'use strict';
const fs = require('fs');
const nodePath = require('path');

const SRC_PATH = nodePath.join(__dirname, '..', 'ilian_extension_exhaustion_pro.js');
const SRC = fs.readFileSync(SRC_PATH, 'utf8');

// ---------------------------------------------------------------- chargement
function slug(label) {
  return String(label).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}
function slugAscii(label) {   // variante plus stricte : tout caractère non ASCII disparaît
  return String(label).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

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
  const names = ['compute', 'analyze', 'readParams', 'computeStats', 'evaluateOutcome', 'newAgg', 'addAgg',
    'profitFactor', 'sessionOf', 'usEasternOffsetMinutes', 'detectInstrument', 'tradeLevels', 'classOf', 'levelOf',
    'fade', 'decimalsOf', 'roundTick', 'parseWindow', 'inWindow', 'sessionBucket'];
  const factory = new Function('input', 'request', SRC + '\nreturn {' + names.map(n => n + ': ' + n).join(', ') + '};');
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
function refRsi(closes, len) {
  const n = closes.length, out = new Array(n).fill(NaN);
  let g = 0, l = 0;
  for (let i = 1; i <= len; i++) { const ch = closes[i] - closes[i - 1]; if (ch > 0) g += ch; else l -= ch; }
  let ag = g / len, al = l / len;
  const val = () => al === 0 ? 100 : ag === 0 ? 0 : 100 - 100 / (1 + ag / al);
  out[len] = val();
  for (let i = len + 1; i < n; i++) {
    const ch = closes[i] - closes[i - 1];
    ag = (ag * (len - 1) + Math.max(ch, 0)) / len;
    al = (al * (len - 1) + Math.max(-ch, 0)) / len;
    out[i] = val();
  }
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

function sigKey(s) { return s.i + ':' + s.side + ':' + s.score + ':' + s.entry + ':' + s.stop + ':' + s.tp1 + ':' + s.tp2 + ':' + s.tp3; }
function confirmed(A) { return A.signals.filter(s => !s.provisional); }

// Construit un scénario de retournement baissier à partir de la VWAP et du σ courants :
// séance en range, poussée haussière rapide jusqu'à environ +2,3σ, étoile filante dont la
// mèche traverse +2σ (jusqu'à +3,2σ) et qui clôture sous +2σ avec un fort volume, puis
// bougie de confirmation qui clôture sous le bas de l'étoile filante.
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
  if (opts.invalidate) push(p, bars[R].h + 3, p - 1, p + 2, 900);
  else push(p, p + 0.5, bars[R].l - 1, bars[R].l - 0.25, 900);
  p = bars[bars.length - 1].c;
  for (let k = 0; k < 120; k++) {                       // retour vers la VWAP (ou pas)
    const o2 = p, c2 = o2 + (opts.noReturn ? 0.6 : -1.2) + 0.5 * gauss(r);
    push(o2, Math.max(o2, c2) + 0.75, Math.min(o2, c2) - 0.75, c2, 350);
    p = bars[bars.length - 1].c;
  }
  return { bars, R, C: R + 1 };
}
function mirrorBars(bars, B) {
  return bars.map(b => ({ time: b.time, o: 2 * B - b.o, h: 2 * B - b.l, l: 2 * B - b.h, c: 2 * B - b.c, v: b.v }));
}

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
    }
    if (d.kind === 'color') assert(/^#[0-9A-Fa-f]{6}$|^rgba\(\d+,\d+,\d+,[0-9.]+\)$/.test(d.def), 'couleur : ' + d.label);
    if (d.kind === 'bool') assert(typeof d.def === 'boolean', 'booléen : ' + d.label);
  }
  assert(mod.decls.length > 100, 'nombre de réglages : ' + mod.decls.length);
});

test('Bac à sable Hyperprop : aucune API interdite dans le script', () => {
  const code = SRC.replace(/\/\/.*$/gm, '').replace(/'(?:[^'\\\n]|\\.)*'/g, "''");
  const forbidden = [/\bnew\s+Function\b/, /\beval\s*\(/, /\bwindow\b/, /\bdocument\b/, /\blocalStorage\b/, /\bsessionStorage\b/,
    /\bfetch\s*\(/, /\bsetTimeout\b/, /\bsetInterval\b/, /\basync\b/, /\bawait\b/, /\bimport\s*\(/, /\brequire\s*\(/, /\bXMLHttpRequest\b/];
  for (const re of forbidden) assert(!re.test(code), 'API interdite : ' + re);
  assert(/^function compute\(bars, inputs, hp, chart\)/m.test(SRC), 'compute(bars, inputs, hp, chart) attendu');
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
});

test('Sessions : début à 18:00 New York en été et en hiver, RTH, fenêtre libre', () => {
  const mod = load();
  const P = mod.readParams(NQ_CHART_1M);
  // été : 18:00 NY = 22:00 UTC ; hiver : 23:00 UTC
  const s1 = mod.sessionOf(Date.UTC(2026, 5, 1, 21, 59), P.sessionStartMin, P.sessionEndMin);
  const s2 = mod.sessionOf(Date.UTC(2026, 5, 1, 22, 0), P.sessionStartMin, P.sessionEndMin);
  assert(!s1.inSession && s2.inSession, 'maintenance 17:00-18:00 NY');
  near(s2.sessionStartUtc, Date.UTC(2026, 5, 1, 22, 0), 0, 'début été');
  const w = mod.sessionOf(Date.UTC(2026, 0, 12, 23, 0), P.sessionStartMin, P.sessionEndMin);
  near(w.sessionStartUtc, Date.UTC(2026, 0, 12, 23, 0), 0, 'début hiver');
  // RTH : les bougies de nuit n'ont pas de VWAP
  const modR = load({ 'vwap-session': 'rth' });
  const bars = nqBars(2000, 3, 60000, modR);
  const A = modR.analyze(bars, modR.readParams(NQ_CHART_1M));
  for (let i = 0; i < bars.length; i++) {
    const t = bars[i].time.getTime();
    const et = new Date(t + modR.usEasternOffsetMinutes(t) * 60000);
    const m = et.getUTCHours() * 60 + et.getUTCMinutes();
    assert((m >= 570 && m < 960) === !!A.inSess[i], 'RTH bougie ' + i);
  }
  // fenêtre libre invalide -> erreur claire
  let err = '';
  try { load({ 'vwap-session': 'custom', 'vwap-debut-de-la-fenetre-libre-hh-mm-new-york': '25:00' }).readParams(NQ_CHART_1M); } catch (e) { err = e.message; }
  assert(/invalide/.test(err), 'erreur heure invalide');
});

test('ATR, RSI, EMA, ADX = formules de référence (Pine / Wilder)', () => {
  const mod = load();
  const bars = gcBars(1500, 5, 60000, mod);
  const A = mod.analyze(bars, mod.readParams(GC_CHART_1M));
  const atr = refAtr(bars, 14), rsi = refRsi(bars.map(b => b.c), 14), ema = refEma(bars.map(b => b.c), 50), adx = refAdx(bars, 14);
  for (let i = 0; i < bars.length; i++) {
    if (isNaN(atr[i])) assert(isNaN(A.atr[i]), 'ATR amorçage ' + i); else near(A.atr[i], atr[i], 1e-9, 'ATR ' + i);
    if (isNaN(rsi[i])) assert(isNaN(A.rsi[i]), 'RSI amorçage ' + i); else near(A.rsi[i], rsi[i], 1e-9, 'RSI ' + i);
    if (isNaN(ema[i])) assert(isNaN(A.emaS[i]), 'EMA amorçage ' + i); else near(A.emaS[i], ema[i], 1e-9, 'EMA ' + i);
    if (!isNaN(adx[i])) near(A.adx[i], adx[i], 1e-9, 'ADX ' + i);
  }
});

test('Scénario SELL : étoile filante à +2σ puis confirmation -> SELL à la clôture de confirmation', () => {
  const mod = load();
  const sc = sellScenario(mod);
  const A = mod.analyze(sc.bars, mod.readParams(NQ_CHART_1M));
  const sells = confirmed(A).filter(s => s.side === 'SELL');
  assert(sells.length >= 1, 'aucun SELL ; filtres : ' + JSON.stringify(A.filtered.filter(f => f.i >= sc.R - 2 && f.i <= sc.C + 2)));
  const s = sells.find(x => x.i === sc.C);
  assert(s, 'SELL attendu sur la bougie de confirmation ' + sc.C + ', obtenu ' + sells.map(x => x.i));
  assert(s.r === sc.R, 'bougie de rejet');
  assert(s.score >= 60 && s.level >= 2, 'score ' + s.score + ' niveau ' + s.level);
  const b = sc.bars;
  assert(s.entry === b[sc.C].c, 'entrée = clôture');
  assert(s.stop === b[sc.R].h + 4 * 0.25, 'stop = haut de la mèche + 4 ticks');
  assert(s.tp2 < s.tp1 && s.tp1 < s.entry && s.stop > s.entry, 'ordre des niveaux');
  near(s.tp2, Math.ceil(A.vwap[sc.C] / 0.25 - 1e-9) * 0.25, 1e-9, 'TP2 = VWAP arrondie vers l entrée');
  assert(s.stopTicks === Math.round((s.stop - s.entry) / 0.25), 'stop en ticks');
  near(s.rr2, (s.entry - s.tp2) / (s.stop - s.entry), 1e-12, 'R/R TP2');
  assert(s.comp.pf.band && s.comp.pf.pattern && s.comp.pf.volume && s.comp.pf.confirm, 'éléments du rejet ' + JSON.stringify(s.comp.pf));
  assert(s.outcome && s.outcome.status === 'target', 'issue ' + JSON.stringify(s.outcome));
  near(s.outcome.pts, s.entry - s.tp2, 1e-9, 'points gagnés');
  assert(A.rejections.some(x => x.i === sc.R && x.d === 1), 'repère de rejet');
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
    near(s2[k].stop, 2 * B - s1[k].stop, 1e-9, 'stop miroir'); near(s2[k].tp2, 2 * B - s1[k].tp2, 1e-9, 'TP2 miroir');
  }
  // sur une marche aléatoire longue aussi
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

test('Invalidation : un nouveau plus haut après le rejet annule le setup', () => {
  const mod = load();
  const sc = sellScenario(mod, { invalidate: true });
  const A = mod.analyze(sc.bars, mod.readParams(NQ_CHART_1M));
  assert(A.invalidations.some(v => v.i === sc.C && v.r === sc.R), 'invalidation attendue');
  assert(!confirmed(A).some(s => s.i === sc.C && s.side === 'SELL'), 'pas de SELL sur la bougie invalidante');
});

test('Confirmation "aucune" : signal à la clôture du rejet ; extension trop faible : aucun signal', () => {
  const mod = load({ 'rejet-confirmation': 'none' });
  const sc = sellScenario(mod);
  const A = mod.analyze(sc.bars, mod.readParams(NQ_CHART_1M));
  assert(confirmed(A).some(s => s.i === sc.R && s.side === 'SELL'), 'SELL attendu sur la bougie de rejet');
  const mod2 = load({ 'signal-extension-minimale-obligatoire': 'extreme', zExtreme: 9 });
  const A2 = mod2.analyze(sc.bars, mod2.readParams(NQ_CHART_1M));
  assert(!confirmed(A2).some(s => s.side === 'SELL' && s.i >= sc.R && s.i <= sc.C), 'aucun SELL attendu');
});

test('Filtre de tendance : "bloquer" refuse le SELL dans une forte hausse, "pénaliser" baisse le score', () => {
  const sc = sellScenario(load());
  const easy = { adxTrend: 1, vwapSlopeAtr: 0 };   // conditions de forte hausse faciles à réunir pendant la poussée
  const modB = load(Object.assign({ 'tendance-filtre': 'block' }, easy, { 'rejet-confirmation': 'none' }));
  const AB = modB.analyze(sc.bars, modB.readParams(NQ_CHART_1M));
  assert(AB.phase[sc.R] === 2, 'phase attendue : forte hausse, obtenu ' + AB.phase[sc.R]);
  assert(!confirmed(AB).some(s => s.i === sc.R), 'SELL bloqué attendu');
  assert(AB.filtered.some(f => f.i === sc.R && f.reason === 'blocked by trend'), 'raison du refus');
  const modP = load(Object.assign({ 'rejet-confirmation': 'none' }, easy));
  const modO = load({ 'tendance-filtre': 'off', 'rejet-confirmation': 'none' });
  const sP = modP.analyze(sc.bars, modP.readParams(NQ_CHART_1M)).sides[0].score[sc.R];
  const AO = modO.analyze(sc.bars, modO.readParams(NQ_CHART_1M));
  const sO = AO.sides[0].score[sc.R];
  assert(sP < sO, 'pénalité attendue : ' + sP + ' vs ' + sO);
});

test('Score : normalisation sur les modules disponibles, Order Flow exclu ou compté', () => {
  const mod = load();
  const P = mod.readParams(NQ_CHART_1M);
  const all1 = { ext: 1, price: 1, mom: 1, rsi: 1, volat: 1, fail: 1, trend: 1 };
  const fn = new Function('input', 'request', SRC + '\nreturn totalScore;')(
    { int: (l, d) => d, float: (l, d) => d, bool: (l, d) => d, color: (l, d) => d, string: (l, d) => d, select: (l, d) => d }, {});
  assert(fn(all1, P) === 100, 'tout à 1 -> 100');
  const P2 = Object.assign({}, P, { ofExclude: false });
  assert(fn(all1, P2) === Math.round(100 * 100 / 120), 'Order Flow compté à 0 -> ' + fn(all1, P2));
  const half = { ext: 0.5, price: 0.5, mom: 0.5, rsi: 0.5, volat: 0.5, fail: 0.5, trend: 0.5 };
  assert(fn(half, P) === 50, 'moitié -> 50');
  assert(mod.classOf(39, P) === 'NO SETUP' && mod.classOf(40, P) === 'WATCH' && mod.classOf(60, P) === 'POTENTIAL SETUP' &&
    mod.classOf(75, P) === 'STRONG SETUP' && mod.classOf(90, P) === 'HIGH CONFLUENCE', 'classes');
  assert(mod.levelOf(0.99, P) === 0 && mod.levelOf(1, P) === 1 && mod.levelOf(2, P) === 2 && mod.levelOf(2.5, P) === 3 && mod.levelOf(3.2, P) === 4, 'niveaux');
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

test('Pas de repaint : chaque préfixe donne les mêmes signaux confirmés et les mêmes scores', () => {
  const mod = load({ minRR: 0.5, signalMinScore: 50 });
  const bars = nqBars(2600, 44, 60000, mod);
  const P = mod.readParams(NQ_CHART_1M);
  const full = mod.analyze(bars, P);
  const fullSig = confirmed(full);
  assert(fullSig.length >= 5, 'pas assez de signaux pour le test : ' + fullSig.length);
  const cuts = [];
  for (const s of fullSig.slice(0, 12)) cuts.push(s.i + 1, s.i + 2, s.i + 3);   // la bougie du signal en cours puis close
  for (let k = 300; k < bars.length; k += 211) cuts.push(k);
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

test('Statistiques : issue stop / objectif / durée, PF, espérance, drawdown, coûts', () => {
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
  // stop touché : le scénario sans retour à la VWAP finit au stop ou en durée maximale
  const sc2 = sellScenario(mod, { noReturn: true });
  const A2 = mod.analyze(sc2.bars, mod.readParams(NQ_CHART_1M));
  const s2 = confirmed(A2).find(x => x.i === sc2.C);
  assert(s2 && (s2.outcome.status === 'stop' || s2.outcome.status === 'time'), 'issue ' + (s2 && s2.outcome.status));
  if (s2.outcome.status === 'stop') near(s2.outcome.r, -1, 1e-9, 'perte = -1R');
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

test('Formes du temps : Date, millisecondes et secondes donnent le même résultat ; volume absent -> erreur', () => {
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
});

function checkOutput(out, n, label) {
  assert(Array.isArray(out.plots), label + ' plots');
  for (const p of out.plots) {
    assert(p.values.length === n, label + ' longueur plot ' + p.title);
    for (const v of p.values) assert(v === null || (typeof v === 'number' && isFinite(v)), label + ' valeur plot');
  }
  const caps = { markers: 2000, labels: 2000, lines: 2000, bg: 2000 };
  for (const k in caps) if (out[k]) assert(out[k].length <= caps[k], label + ' ' + k + ' ' + out[k].length);
  if (out.boxes) assert(out.boxes.length <= 4 * 5000, label + ' boxes');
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
  for (const l of out.lines || []) for (const k of ['x1', 'x2', 'y1', 'y2']) assert(isFinite(l[k]), label + ' ligne ' + k);
  for (const b of out.boxes || []) for (const k of ['x1', 'x2', 'y1', 'y2']) assert(isFinite(b[k]), label + ' boîte ' + k);
}

test('Sorties compute() : NQ 1m / 5m et GC 1m / 5m, graphique et volet des scores, limites Hyperprop', () => {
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
    assert(out.tables.length === 2, name + ' tableau + stats');
    const A = mod.analyze(bars, mod.readParams(chart));
    const perDay = confirmed(A).length / (count * period / 86400000);
    assert(perDay < 40, name + ' trop de signaux : ' + perDay.toFixed(1) + ' par jour');
    const modS = load({ 'general-affichage': 'scores' });
    const outS = modS.compute(bars, {}, { chart }, chart);
    checkOutput(outS, bars.length, name + ' scores');
    assert(outS.range.min === 0 && outS.range.max === 100 && outS.plots.length === 2, name + ' volet');
    const outM = load({ 'general-affichage': 'scores', 'volet-scores-style': 'mirror' }).compute(bars, {}, { chart }, chart);
    checkOutput(outM, bars.length, name + ' miroir');
    for (const v of outM.plots[1].values) assert(v === null || v <= 0, 'miroir : baissier négatif');
    console.log('    ' + name + ' : ' + bars.length + ' bougies, ' + confirmed(A).length + ' signaux (' + perDay.toFixed(1) + '/jour), ' +
      A.stats.all.n + ' évalués, gain ' + (A.stats.all.n ? (100 * A.stats.all.wins / A.stats.all.n).toFixed(1) : '—') + ' %, E ' +
      (A.stats.all.n ? (A.stats.all.sumR / A.stats.all.n).toFixed(3) : '—') + ' R (données synthétiques : aucune conclusion de performance)');
  }
});

test('Réglages d affichage : zones, lignes, repères, tableau compact', () => {
  const mod = load({ 'zones-remplissage-entre-les-bandes': 'outer', zoneBars: 100, 'objectifs-lignes-de-trade': 'all',
    'reperes-setups-invalides': true, 'alertes-reperes-sur-le-graphique': true, 'tableau-contenu': 'compact', 'stats-afficher': false });
  const bars = nqBars(3000, 12, 60000, mod);
  const out = mod.compute(bars, {}, { chart: NQ_CHART_1M }, NQ_CHART_1M);
  checkOutput(out, bars.length, 'réglages');
  assert(out.boxes.length <= 200 && out.boxes.length > 0, 'zones externes seulement : ' + out.boxes.length);
  assert(out.boxes[0].x1 > out.boxes[out.boxes.length - 1].x1, 'boîtes de la plus récente à la plus ancienne');
  assert(out.tables.length === 1, 'stats masquées');
  const off = load({ 'zones-remplissage-entre-les-bandes': 'off', 'vwap-afficher-la-vwap': false, 'bande-haute-3-afficher': false });
  const out2 = off.compute(bars, {}, { chart: NQ_CHART_1M }, NQ_CHART_1M);
  assert(out2.boxes.length === 0 && out2.plots.length === 5, 'masquage');
});

test('Alertes : pas de répétition dans une même extension', () => {
  const mod = load();
  const bars = nqBars(6000, 5, 60000, mod);
  const A = mod.analyze(bars, mod.readParams(NQ_CHART_1M));
  const seen = new Map();
  for (const a of A.alerts) {
    if (a.type !== 'BAND2' && a.type !== 'BAND3') continue;
    const k = a.type + a.d;
    if (seen.has(k)) {
      const j = seen.get(k);
      // entre deux alertes identiques, la clôture est revenue sur la VWAP (ou nouvelle session)
      let back = false;
      for (let x = j; x <= a.i; x++) if (A.sides[a.d > 0 ? 0 : 1].zC[x] <= 0 || A.isStart[x] || !A.inSess[x]) back = true;
      assert(back, 'alerte répétée sans retour à la VWAP : ' + a.type + ' ' + j + ' -> ' + a.i);
    }
    seen.set(k, a.i);
  }
  assert(A.alerts.length > 0, 'aucune alerte');
});

test('Absence d anticipation : sur une marche aléatoire pure, aucune espérance positive', () => {
  // Sur une martingale, aucune règle causale ne peut gagner en moyenne. Une espérance
  // nettement positive trahirait une lecture du futur (et les règles prudentes de
  // l'évaluation, stop d'abord, la tirent plutôt vers le bas).
  const mod = load({ minRR: 0, signalMinScore: 45 });
  const rs = [];
  for (const seed of [101, 202, 303, 404, 505, 606]) {
    const bars = nqBars(15000, seed, 60000, mod, { meanRev: 0 });
    const A = mod.analyze(bars, mod.readParams(NQ_CHART_1M));
    for (const s of confirmed(A)) if (s.outcome && s.outcome.status !== 'open') rs.push(s.outcome.r);
  }
  const m = rs.reduce((a, b) => a + b, 0) / rs.length;
  const sd = Math.sqrt(rs.reduce((a, b) => a + (b - m) * (b - m), 0) / (rs.length - 1));
  const se = sd / Math.sqrt(rs.length);
  console.log('    ' + rs.length + ' trades, espérance ' + m.toFixed(3) + ' R, erreur type ' + se.toFixed(3));
  assert(rs.length > 300, 'échantillon trop petit');
  assert(m < 2.5 * se, 'espérance positive suspecte : ' + m.toFixed(3) + ' R');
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
