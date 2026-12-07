// =============================================================================
//  Tests hors plateforme de ILIAN MARKET MAP PRO (Node.js, sans dépendance)
//  Lancer : node HyperProp/IlianMarketMapPro/tests/test_market_map_pro.js
//
//  Le script est chargé tel quel ; "input" et "request" sont simulés comme le
//  documente Hyperprop (chaque déclaration renvoie la valeur en vigueur).
//  Les bougies ont la forme documentée : { time: Date, o, h, l, c, v }.
//  Les références (VWAP, profil, ATR, fuseau horaire) sont recalculées ici par des
//  méthodes différentes de celles du script.
// =============================================================================
'use strict';
const fs = require('fs');
const nodePath = require('path');

const SRC_PATH = nodePath.join(__dirname, '..', 'ilian_market_map_pro.js');
const SRC = fs.readFileSync(SRC_PATH, 'utf8');

// ---------------------------------------------------------------- chargement
function slug(label) {
  return String(label).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}
function slugAscii(label) {   // variante plus stricte : tout caractère non ASCII disparaît
  return String(label).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

const EXPORTS = ['compute', 'analyze', 'readParams', 'computeProfile', 'computeZones', 'zoneAt', 'buildOutput', 'shownZones',
  'listSessions', 'buildProfiles', 'fmtPrice', 'sessionOf', 'usEasternOffsetMinutes', 'etMinutes', 'detectInstrument',
  'autoRowTicks', 'decimalsOf', 'fade', 'hhmm'];

// overrides : clé du réglage (ex. rowTicks) ou son libellé exact (ex. 'Session · Type').
function load(overrides) {
  overrides = overrides || {};
  const has = (k) => Object.prototype.hasOwnProperty.call(overrides, k);
  const decls = [];
  const used = new Set();
  function declare(kind, label, def, extra) {
    const opts = kind === 'int' || kind === 'float' ? extra : null;
    const key = (opts && opts.key) || slug(label);
    decls.push({ kind: kind, label: label, def: def, extra: extra, key: key });
    used.add(key); used.add(label);
    return has(key) ? overrides[key] : has(label) ? overrides[label] : def;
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

// ---------------------------------------------------------------- données de test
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

// ---------------------------------------------------------------- outils de test
const tests = [];
function test(name, fn) { tests.push({ name, fn }); }
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion'); }
function near(a, b, tol, msg) { if (!(Math.abs(a - b) <= tol)) throw new Error((msg || 'écart') + ' : ' + a + ' vs ' + b); }
function throwsWith(fn, text) {
  try { fn(); } catch (e) { assert(String(e.message).indexOf(text) >= 0, 'message inattendu : ' + e.message); return; }
  throw new Error('une erreur contenant « ' + text + ' » était attendue');
}

// Heure de New York par l'API Intl (indépendante du calcul d'heure d'été du script).
const ET_FMT = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour12: false, weekday: 'short',
  year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
function etParts(ms) {
  const o = {};
  for (const p of ET_FMT.formatToParts(new Date(ms))) o[p.type] = p.value;
  return { minute: (+o.hour % 24) * 60 + +o.minute, day: o.year + '-' + o.month + '-' + o.day, weekday: o.weekday };
}

const RTH_CHART = NQ_CHART_1M;
const T_RTH_OPEN = Date.UTC(2026, 5, 2, 13, 30);      // mar. 2 juin 2026 09:30 New York (UTC-4)

// Séquence de bougies fabriquée à la main : toutes les bougies d'une minute, à partir de "start".
function Sc(start) { this.bars = []; this.t0 = start === undefined ? T_RTH_OPEN : start; }
Sc.prototype.push = function (o, h, l, c, v) {
  const b = { time: new Date(this.t0 + this.bars.length * 60000), o: o, h: Math.max(h, o, c), l: Math.min(l, o, c), c: c, v: v };
  this.bars.push(b);
  return this.bars.length - 1;
};
// Marche en dents de scie, volume 100, étendue constante de 0,75 (aucun pivot strict).
Sc.prototype.base = function (n, mid) {
  mid = mid === undefined ? 100 : mid;
  for (let k = 0; k < n; k++) this.push(mid + (k % 2 ? 0.25 : 0), mid + 0.5, mid - 0.25, mid + (k % 2 ? 0 : 0.25), 100);
};
// Pivot haut : 8 bougies de hauts croissants, le pivot (volume vol), 4 bougies de hauts décroissants.
// Renvoie l'indice du pivot ; la zone est connue à pivot + 4.
Sc.prototype.supplyPivot = function (high, vol) {
  for (let j = 1; j <= 8; j++) { const h = high - 0.5 * (9 - j); this.push(h - 0.75, h, h - 1.0, h - 0.25, 100); }
  const p = this.push(high - 0.75, high, high - 1.25, high - 0.5, vol);
  for (let j = 1; j <= 4; j++) { const h = high - 0.75 - 0.25 * (j - 1); this.push(h - 0.5, h, h - 1.0, h - 0.75, 100); }
  return p;
};
const sideOf = (A, d) => A.zones.filter(z => z.d === d);
const rowsVol = (pr) => pr.rows.reduce((s, r) => s + r.vol, 0);

// ---------------------------------------------------------------- 1. contrat Hyperprop
test('Réglages : clés uniques, défauts dans les bornes, groupes attendus', () => {
  const mod = load();
  const seen = new Map(), seenAscii = new Map(), labels = new Set();
  for (const d of mod.decls) {
    assert(!seen.has(d.key), 'clé en double : ' + d.key + ' (' + d.label + ' / ' + seen.get(d.key) + ')'); seen.set(d.key, d.label);
    assert(!labels.has(d.label), 'libellé en double : ' + d.label); labels.add(d.label);
    const k2 = slugAscii(d.label);
    if (d.kind !== 'int' && d.kind !== 'float') { assert(!seenAscii.has(k2) || k2 === '', 'slug ASCII en double : ' + k2); seenAscii.set(k2, d.label); }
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
  for (const g of ['Session · ', 'VWAP · ', 'Profil · ', 'POC · ', 'Value Area · ', 'Zones · ', 'Affichage · ']) {
    assert(mod.decls.some(d => d.label.indexOf(g) === 0), 'groupe absent : ' + g);
  }
  // valeurs par défaut de la photo de référence : séance RTH, VWAP rose, POC pointillé blanc, zones actives
  const def = (k) => mod.decls.find(d => d.key === k || d.key === slug(k)).def;
  assert(def('Session · Type') === 'rth' && def('profileSessions') === 1 && def('valueAreaPct') === 70);
  assert(def('Zones · Afficher') === true && def('POC · Style') === 'dashed' && def('VWAP · Couleur') === '#E91E63');
  console.log('    ' + mod.decls.length + ' réglages');
});

test('Bac à sable Hyperprop : aucune API interdite, signature compute(bars, inputs, hp, chart)', () => {
  const code = SRC.replace(/\/\/.*$/gm, '').replace(/'(?:[^'\\\n]|\\.)*'/g, "''");
  const forbidden = [/\bnew\s+Function\b/, /\beval\s*\(/, /\bwindow\b/, /\bdocument\b/, /\blocalStorage\b/, /\bsessionStorage\b/,
    /\bfetch\s*\(/, /\bsetTimeout\b/, /\bsetInterval\b/, /\basync\b/, /\bawait\b/, /\bimport\s*\(/, /\brequire\s*\(/, /\bXMLHttpRequest\b/,
    /\bMath\.random\b/];
  for (const re of forbidden) assert(!re.test(code), 'API interdite : ' + re);
  assert(/^function compute\(bars, inputs, hp, chart\)/m.test(SRC), 'compute(bars, inputs, hp, chart) attendu');
  assert(!/EXHAUSTION|SETUP|TARGET/.test(SRC), 'reste d un autre indicateur dans le script');
  const mod = load();
  assert(Array.isArray(mod.compute([], {}, {}, NQ_CHART_1M).plots), 'sortie vide : { plots: [] }');
});

// ---------------------------------------------------------------- 2. sessions et VWAP
test('Session RTH : appartenance des bougies = heure de New York calculée par Intl', () => {
  const mod = load();
  for (const bars of [nqBars(4500, 4, 60000, mod), gcBars(4500, 5, 60000, mod)]) {   // été et hiver
    const A = mod.analyze(bars, mod.readParams(bars === undefined ? NQ_CHART_1M : NQ_CHART_1M));
    let inCount = 0;
    for (let i = 0; i < bars.length; i++) {
      const e = etParts(bars[i].time.getTime());
      const expected = e.minute >= 570 && e.minute < 960 && e.weekday !== 'Sat' && e.weekday !== 'Sun';
      assert((A.inSess[i] === 1) === expected, 'bougie ' + i + ' ' + e.day + ' ' + e.minute + ' : ' + A.inSess[i]);
      if (expected) inCount++;
    }
    assert(inCount > 700, 'trop peu de bougies RTH : ' + inCount);
  }
});

test('VWAP de séance RTH et Globex = référence recalculée bougie par bougie', () => {
  const mod = load();
  const bars = nqBars(4500, 11, 60000, mod);
  for (const [type, s0, s1] of [['rth', 9 * 60 + 30, 16 * 60], ['globex', 18 * 60, 17 * 60]]) {
    const m2 = load({ 'Session · Type': type });
    const A = m2.analyze(bars, m2.readParams(NQ_CHART_1M));
    const ref = refSessionVwap(bars, mod, s0, s1);
    let checked = 0;
    for (let i = 0; i < bars.length; i++) {
      if (isNaN(ref.vw[i])) { assert(isNaN(A.vwap[i]), type + ' : VWAP hors session ' + i); continue; }
      near(A.vwap[i], ref.vw[i], 1e-7, type + ' VWAP ' + i);
      near(A.sigma[i], ref.sd[i], 1e-6, type + ' sigma ' + i);
      checked++;
    }
    assert(checked > 700, type + ' : ' + checked);
  }
});

test('VWAP : sources de prix, redémarrage à chaque séance, fenêtre libre', () => {
  const mod = load();
  const bars = nqBars(4500, 12, 60000, mod);
  // close : VWAP = Σ v·c / Σ v sur la séance (référence directe)
  const m2 = load({ 'VWAP · Prix retenu par bougie': 'close' });
  const A = m2.analyze(bars, m2.readParams(NQ_CHART_1M));
  const byDay = new Map();
  for (let i = 0; i < bars.length; i++) {
    const e = etParts(bars[i].time.getTime());
    if (!(e.minute >= 570 && e.minute < 960) || e.weekday === 'Sat' || e.weekday === 'Sun') continue;
    const s = byDay.get(e.day) || { sw: 0, swx: 0 }; byDay.set(e.day, s);
    s.sw += bars[i].v; s.swx += bars[i].v * bars[i].c;
    near(A.vwap[i], s.swx / s.sw, 1e-7, 'VWAP close ' + i);
  }
  assert(byDay.size >= 3, 'séances : ' + byDay.size);
  // fenêtre libre 08:20 → 13:30
  const m3 = load({ 'Session · Type': 'custom' });
  const A3 = m3.analyze(bars, m3.readParams(NQ_CHART_1M));
  const ref = refSessionVwap(bars, mod, 8 * 60 + 20, 13 * 60 + 30);
  for (let i = 0; i < bars.length; i++) {
    if (isNaN(ref.vw[i])) assert(isNaN(A3.vwap[i])); else near(A3.vwap[i], ref.vw[i], 1e-7, 'custom ' + i);
  }
  // la VWAP repart de zéro à l'ouverture de chaque séance : 1re bougie = prix de la bougie
  for (let i = 0; i < bars.length; i++) if (A.isStart[i]) near(A.vwap[i], bars[i].c, 1e-9, 'redémarrage ' + i);
});

test('Hyperprop : heure d\'été et d\'hiver, séance partielle du début masquée', () => {
  const mod = load();
  // données commençant à 11:00 New York : la 1re séance est incomplète
  const sc = new Sc(Date.UTC(2026, 5, 2, 15, 0));
  sc.base(120);                                          // 11:00 → 13:00
  const A = mod.analyze(sc.bars, mod.readParams(NQ_CHART_1M));
  assert(A.partial[0] === 1 && A.inSess[0] === 1);
  const out = mod.compute(sc.bars, {}, {}, NQ_CHART_1M);
  assert(out.plots[0].values.every(v => v === null), 'VWAP de séance incomplète affichée');
  assert(out.boxes.length === 0 && !out.labels.some(l => /VWAP|POC/.test(l.text)), 'profil / étiquette d\'une séance incomplète');
  const m2 = load({ 'Session · Masquer la session incomplète du début': false });
  const out2 = m2.compute(sc.bars, {}, {}, NQ_CHART_1M);
  assert(out2.plots[0].values[119] !== null && out2.boxes.length > 0, 'doit s\'afficher quand on le demande');
  // hiver : 09:30 New York = 14:30 UTC
  const w = new Sc(Date.UTC(2026, 0, 13, 14, 30)); w.base(30);
  const Aw = mod.analyze(w.bars, mod.readParams(NQ_CHART_1M));
  assert(Aw.inSess[0] === 1 && Aw.partial[0] === 0 && Aw.isStart[0] === 1, 'ouverture RTH d\'hiver');
});

// ---------------------------------------------------------------- 3. profil de volume
test('Profil : cas construit à la main (volumes, POC, Value Area)', () => {
  const mod = load({ rowTicks: 4, valueAreaPct: 70 });
  const sc = new Sc();
  sc.push(100, 102, 100, 101, 200);        // [100,102]  : 100 dans la ligne 100, 100 dans la ligne 101
  sc.push(101.25, 101.5, 101, 101.25, 300);   // tout dans la ligne 101
  sc.push(100.25, 100.5, 99.5, 100, 100);  // [99,5 ; 100,5] : 50 en 99, 50 en 100
  const P = mod.readParams(NQ_CHART_1M);
  const A = mod.analyze(sc.bars, P);
  const pr = A.profiles[0];
  assert(pr && pr.rowH === 1 && pr.rows.length === 3, 'lignes : ' + (pr && pr.rows.length));
  const v = pr.rows.map(r => r.vol);
  near(v[0], 50, 1e-9); near(v[1], 150, 1e-9); near(v[2], 400, 1e-9);
  assert(pr.rows[0].lo === 99 && pr.rows[2].hi === 102);
  near(pr.total, 600, 1e-9);
  assert(pr.pocIdx === 2 && pr.poc === 101.5, 'POC ' + pr.poc);
  // 70 % de 600 = 420 : POC 400 < 420, rien au-dessus -> on descend d'une ligne (150) = 550
  assert(pr.val === 100 && pr.vah === 102, 'VAL ' + pr.val + ' VAH ' + pr.vah);
  near(pr.vaVolume, 550, 1e-9);
  assert(pr.rows.map(r => r.inVa).join() === 'false,true,true');
  // répartition « typical » : tout le volume au prix typique (h+l+c)/3
  const mt = load({ rowTicks: 4, 'Profil · Répartition du volume': 'typical' });
  const At = mt.analyze(sc.bars, mt.readParams(NQ_CHART_1M));
  const vt = At.profiles[0].rows.map(r => r.vol);
  // 1re bougie : (102+100+101)/3 = 101,0 -> ligne 101 ; 2e : 101,25 -> 101 ; 3e : 100,0 -> ligne 100
  near(vt[2], 500, 1e-9); near(vt[1], 100, 1e-9); assert(vt[0] === 0);
});

test('Profil : méthode des paires pour la Value Area, POC à égalité = ligne la plus basse', () => {
  // lignes de 1 point : A 40, B 40, C 100 (POC), D 50. Paires : au-dessus 50 < 80 en dessous -> on descend de DEUX lignes.
  // (Une méthode ligne par ligne irait d'abord en D : 50 > 40 -> VA différente.)
  const mod = load({ rowTicks: 4, valueAreaPct: 70 });
  const sc = new Sc();
  sc.push(100.5, 100.75, 100.25, 100.5, 40); sc.push(101.5, 101.75, 101.25, 101.5, 40);
  sc.push(102.5, 102.75, 102.25, 102.5, 100); sc.push(103.5, 103.75, 103.25, 103.5, 50);
  const pr = mod.analyze(sc.bars, mod.readParams(NQ_CHART_1M)).profiles[0];
  assert(pr.rows.length === 4 && pr.pocIdx === 2, 'quatre lignes, POC en C');
  assert(pr.rows.map(r => r.inVa).join() === 'true,true,true,false', 'VA : ' + pr.rows.map(r => r.inVa));
  assert(pr.val === 100 && pr.vah === 103 && pr.vaVolume === 180, 'VAL ' + pr.val + ' VAH ' + pr.vah + ' vol ' + pr.vaVolume);
  // symétrique : A 50, B 100 (POC), C 40, D 40 -> au-dessus 80 ≥ 50 en dessous : on monte de DEUX lignes (B, C, D)
  const up = new Sc();
  up.push(100.5, 100.75, 100.25, 100.5, 50); up.push(101.5, 101.75, 101.25, 101.5, 100);
  up.push(102.5, 102.75, 102.25, 102.5, 40); up.push(103.5, 103.75, 103.25, 103.5, 40);
  const pu = mod.analyze(up.bars, mod.readParams(NQ_CHART_1M)).profiles[0];
  assert(pu.rows.map(r => r.inVa).join() === 'false,true,true,true' && pu.val === 101 && pu.vah === 104 && pu.vaVolume === 180, 'VA vers le haut : ' + pu.rows.map(r => r.inVa));
  // égalité des deux paires (50 = 50) : convention du script, on monte
  const eq = new Sc();
  [30, 20, 100, 20, 30].forEach((v, q) => eq.push(100.5 + q, 100.75 + q, 100.25 + q, 100.5 + q, v));
  const pe = mod.analyze(eq.bars, mod.readParams(NQ_CHART_1M)).profiles[0];
  assert(pe.rows.map(r => r.inVa).join() === 'false,false,true,true,true', 'égalité : ' + pe.rows.map(r => r.inVa));
  // 100 % : toutes les lignes
  const m100 = load({ rowTicks: 4, valueAreaPct: 100 });
  assert(m100.analyze(sc.bars, m100.readParams(NQ_CHART_1M)).profiles[0].rows.every(r => r.inVa));
  // POC à égalité : A = B = 100 -> la ligne la plus basse
  const t = new Sc();
  t.push(100.5, 100.75, 100.25, 100.5, 100); t.push(101.5, 101.75, 101.25, 101.5, 100); t.push(102.5, 102.75, 102.25, 102.5, 50);
  const pt = mod.analyze(t.bars, mod.readParams(NQ_CHART_1M)).profiles[0];
  assert(pt.pocIdx === 0 && pt.poc === 100.5, 'égalité : POC ' + pt.poc);
});

test('Profil : volume conservé, POC et Value Area = référence indépendante', () => {
  for (const dist of ['uniform', 'typical']) {
    const mod = load({ 'Profil · Répartition du volume': dist, profileSessions: 3 });
    const bars = nqBars(4500, 21, 60000, mod);
    const P = mod.readParams(NQ_CHART_1M);
    const A = mod.analyze(bars, P);
    assert(A.profiles.length === 3, 'séances : ' + A.profiles.length);
    for (const pr of A.profiles) {
      const s = pr.session;
      let sumBars = 0;
      for (let i = s.first; i <= s.last; i++) sumBars += bars[i].v;
      near(rowsVol(pr), sumBars, 1e-6 * sumBars, dist + ' : volume conservé');
      near(pr.total, sumBars, 1e-6 * sumBars);
      // référence « par ligne » : on parcourt les lignes puis les bougies
      for (let r = 0; r < pr.rows.length; r++) {
        const row = pr.rows[r];
        let ref = 0;
        for (let i = s.first; i <= s.last; i++) {
          const b = bars[i];
          if (dist === 'typical' && b.h > b.l) {
            const x = (b.h + b.l + b.c) / 3;
            if (x >= row.lo - 1e-9 && x < row.hi - 1e-9 || (r === pr.rows.length - 1 && x >= row.lo - 1e-9)) ref += b.v;
          } else if (b.h > b.l) {
            const ov = Math.min(b.h, row.hi) - Math.max(b.l, row.lo);
            if (ov > 0) ref += b.v * ov / (b.h - b.l);
          } else if (b.l >= row.lo - 1e-9 && b.l < row.hi - 1e-9) ref += b.v;
        }
        near(row.vol, ref, 1e-6 * Math.max(1, ref), dist + ' ligne ' + r);
      }
      // POC = ligne la plus fournie (la plus basse en cas d'égalité)
      let best = 0;
      for (let r = 1; r < pr.rows.length; r++) if (pr.rows[r].vol > pr.rows[best].vol) best = r;
      assert(pr.pocIdx === best, dist + ' POC');
      near(pr.poc, Math.round((pr.rows[best].lo + pr.rows[best].hi) / 2 / 0.25) * 0.25, 1e-9);
      // Value Area : contiguë, contient le POC, ≥ 70 %, et minimale au pas près de la méthode des paires
      const inVa = pr.rows.map((r, q) => r.inVa ? q : -1).filter(q => q >= 0);
      const vl = inVa[0], vh = inVa[inVa.length - 1];
      assert(inVa.length === vh - vl + 1 && vl <= best && best <= vh, dist + ' VA contiguë avec POC');
      let vaSum = 0;
      for (let q = vl; q <= vh; q++) vaSum += pr.rows[q].vol;
      near(vaSum, pr.vaVolume, 1e-6 * vaSum);
      assert(vaSum >= 0.7 * pr.total - 1e-6 || (vl === 0 && vh === pr.rows.length - 1), dist + ' VA ≥ 70 %');
      if (vh - vl >= 2) {
        const lessLow = vaSum - pr.rows[vl].vol - pr.rows[vl + 1].vol, lessHigh = vaSum - pr.rows[vh].vol - pr.rows[vh - 1].vol;
        assert(Math.min(lessLow, lessHigh) < 0.7 * pr.total, dist + ' VA minimale');
      }
      near(pr.val, pr.rows[vl].lo, 1e-9); near(pr.vah, pr.rows[vh].hi, 1e-9);
    }
  }
});

test('Profil : hauteur de ligne (auto, manuelle), plafond de 200 lignes, tick de l\'instrument', () => {
  const mod = load();
  const nq = nqBars(4500, 31, 60000, mod), nq5 = nqBars(1200, 32, 300000, mod), gc = gcBars(4500, 33, 60000, mod), gc5 = gcBars(1200, 34, 300000, mod);
  const rt = (bars, chart) => mod.analyze(bars, mod.readParams(chart)).profiles[0].rowTicks;
  assert(rt(nq, NQ_CHART_1M) === 10 && rt(nq5, NQ_CHART_5M) === 20, 'NQ auto : 2,5 pts en 1 min, 5 pts en 5 min');
  assert(rt(gc, GC_CHART_1M) === 5 && rt(gc5, GC_CHART_5M) === 10, 'GC auto : 0,5 pt en 1 min, 1 pt en 5 min');
  const m1 = load({ rowTicks: 1 });
  const pr = m1.analyze(nq, m1.readParams(NQ_CHART_1M)).profiles[0];
  assert(pr.rows.length <= 200 && pr.rowTicks >= 2 && (pr.rowTicks & (pr.rowTicks - 1)) === 0, 'plafond : ' + pr.rows.length + ' lignes de ' + pr.rowTicks);
  const m2 = load({ rowTicks: 8 });
  const p2 = m2.analyze(nq5, m2.readParams(NQ_CHART_5M)).profiles[0];
  assert(p2.rowTicks === 8 && Math.abs(p2.rowH - 2) < 1e-9, 'hauteur manuelle');
  // toutes les lignes sont alignées sur la grille de hauteur rowH
  for (const r of p2.rows) near(Math.round(r.lo / p2.rowH) * p2.rowH, r.lo, 1e-6, 'grille');
});

test('Profil : affichage (largeurs proportionnelles, couleurs, POC, ordre des séances)', () => {
  const mod = load({ profileSessions: 2 });
  const bars = nqBars(4500, 41, 60000, mod);
  const P = mod.readParams(NQ_CHART_1M);
  const A = mod.analyze(bars, P);
  const out = mod.buildOutput(A, P);
  const lastClose = bars.length - 1 + P.rightPad;
  let at = 0;
  for (let k = 0; k < A.profiles.length; k++) {
    const pr = A.profiles[k], s = pr.session;
    const vmax = Math.max(...pr.rows.map(r => r.vol));
    const live = pr.rows.filter(r => r.vol > 0).length;
    const boxes = out.boxes.slice(at, at + live); at += live;
    assert(boxes.every(b => b.x1 === s.first - 0.5), 'départ à la 1re bougie de la séance');
    for (const b of boxes) {
      const row = pr.rows.find(r => r.hi === b.y1 && r.lo === b.y2);
      assert(row, 'boîte sans ligne');
      near(b.x2 - b.x1, Math.max(0.3, P.profileWidth * row.vol / vmax), 1e-9, 'largeur');
      const exp = pr.rows.indexOf(row) === pr.pocIdx ? P.pocBarColor : row.inVa ? P.vaColor : P.profileColor;
      assert(b.bg === exp, 'couleur');
    }
    assert(Math.max(...boxes.map(b => b.x2 - b.x1)) === P.profileWidth, 'la ligne du POC a la largeur maximale');
    // ligne du POC
    const line = out.lines.find(l => l.y1 === pr.poc && l.x1 === s.first - 0.5);
    assert(line && line.style === 'dashed' && line.color === '#FFFFFF', 'ligne POC');
    near(line.x2, pr.current ? lastClose : s.last + 0.5, 1e-9, 'fin de la ligne POC');
  }
  assert(A.profiles[0].current && !A.profiles[1].current && A.profiles[0].session.first > A.profiles[1].session.first, 'plus récente d\'abord');
  const labels = out.labels.map(l => l.text);
  assert(labels.filter(t => /^POC /.test(t)).length === 1, 'une seule étiquette POC (séance en cours)');
  assert(labels.indexOf('POC ' + mod.fmtPrice(A.profiles[0].poc, P)) >= 0, 'texte de l\'étiquette POC : ' + labels.join('|'));
});

// ---------------------------------------------------------------- 4. affichage
test('Affichage : étiquettes de prix avec séparateur de milliers, VWAP à droite de la dernière bougie', () => {
  const mod = load();
  assert(mod.fmtPrice(21166.25, { decimals: 2 }) === '21,166.25' && mod.fmtPrice(2673.8, { decimals: 1 }) === '2,673.8');
  assert(mod.fmtPrice(999.5, { decimals: 2 }) === '999.50' && mod.fmtPrice(1234567.1, { decimals: 1 }) === '1,234,567.1');
  assert(mod.fmtPrice(null, { decimals: 2 }) === '—' && mod.fmtPrice(NaN, { decimals: 2 }) === '—');
  const sc = new Sc(); sc.base(60);                        // 09:30 → 10:30, dans la séance
  const P = mod.readParams(NQ_CHART_1M);
  const A = mod.analyze(sc.bars, P);
  const out = mod.buildOutput(A, P);
  const n = sc.bars.length;
  const lab = out.labels.find(l => /^VWAP /.test(l.text));
  assert(lab && lab.x === n - 1 + P.rightPad && lab.anchor === 'right' && lab.text === 'VWAP ' + mod.fmtPrice(A.vwap[n - 1], P), 'étiquette VWAP : ' + JSON.stringify(lab));
  const dot = out.lines.find(l => l.style === 'dotted');
  assert(dot && dot.x1 === n - 1 && dot.x2 === lab.x && dot.y1 === A.vwap[n - 1], 'raccord pointillé jusqu\'à l\'étiquette');
  const plot = out.plots[0];
  assert(plot.title === 'VWAP' && plot.style === 'line' && plot.values.length === n && plot.color === '#E91E63' && plot.width === 2);
  // données qui s'arrêtent hors séance : plus d'étiquette VWAP, le profil reste
  const sc2 = new Sc(); sc2.base(420);                      // 09:30 → 16:30
  const out2 = mod.compute(sc2.bars, {}, {}, NQ_CHART_1M);
  assert(!out2.labels.some(l => /^VWAP /.test(l.text)) && out2.labels.some(l => /^POC /.test(l.text)), 'hors séance');
  assert(out2.plots[0].values[419] === null && out2.plots[0].values[100] !== null);
});

test('Affichage : interrupteurs (VWAP, profil, POC, VAH/VAL, zones, tableau)', () => {
  const sc = new Sc(); sc.base(40); sc.supplyPivot(105, 500); sc.base(40);
  const run = (ov) => { const m = load(ov); return m.compute(sc.bars, {}, {}, NQ_CHART_1M); };
  const base = run({});
  assert(base.plots.length === 1 && base.boxes.length > 0 && base.lines.length >= 2 && base.tables.length === 0);
  const noVwap = run({ 'VWAP · Afficher': false });
  assert(noVwap.plots.length === 0 && !noVwap.labels.some(l => /^VWAP/.test(l.text)));
  const noProfile = run({ 'Profil · Afficher': false });
  assert(!noProfile.lines.some(l => l.style === 'dashed') && !noProfile.labels.some(l => /^POC/.test(l.text)), 'sans profil : ni POC ni boîtes de profil');
  const noPoc = run({ 'POC · Afficher la ligne': false });
  assert(!noPoc.lines.some(l => l.style === 'dashed') && noPoc.boxes.length === base.boxes.length && !noPoc.labels.some(l => /^POC/.test(l.text)));
  const noPocLabel = run({ 'POC · Étiquette de prix à droite': false });
  assert(noPocLabel.lines.some(l => l.style === 'dashed') && !noPocLabel.labels.some(l => /^POC/.test(l.text)));
  const va = run({ 'Value Area · Afficher VAH et VAL': true });
  assert(va.lines.length === base.lines.length + 2 && va.labels.filter(l => /^VA[HL] /.test(l.text)).length === 2);
  const noZones = run({ 'Zones · Afficher': false });
  assert(noZones.boxes.every(b => !b.text) && base.boxes.filter(b => b.text).length >= 1, 'zones masquables');
  const tab = run({ 'Affichage · Tableau récapitulatif': true });
  assert(tab.tables.length === 1 && tab.tables[0].position === 'top-left' && tab.tables[0].cells.length >= 6);
  assert(tab.tables[0].cells[0][0].text === 'ILIAN MARKET MAP');
  const noLabel = run({ 'VWAP · Étiquette de prix à droite': false });
  assert(!noLabel.labels.some(l => /^VWAP/.test(l.text)) && !noLabel.lines.some(l => l.style === 'dotted'));
  const noPad = run({ rightPad: 0 });
  assert(!noPad.lines.some(l => l.style === 'dotted'), 'rightPad 0 : pas de raccord');
});

test('Profil : plusieurs séances, séance incomplète du début, étiquettes uniquement sur la séance en cours', () => {
  const mod = load({ profileSessions: 5, 'Affichage · Tableau récapitulatif': true });
  // début à 11:00 NY (séance 1 incomplète), puis 2 séances complètes et une séance en cours
  const bars = [];
  const mk = (day, h, m, n) => { const s = new Sc(Date.UTC(2026, 5, day, h + 4, m)); s.base(n, 100 + day); return s.bars; };
  const all = mk(2, 11, 0, 300).concat(mk(3, 9, 30, 390), mk(4, 9, 30, 390), mk(5, 9, 30, 120));
  const P = mod.readParams(NQ_CHART_1M);
  const A = mod.analyze(all, P);
  assert(A.profiles.length === 3, 'la séance incomplète n\'a pas de profil : ' + A.profiles.length);
  assert(A.profiles.map(p => p.current).join() === 'true,false,false');
  const out = mod.buildOutput(A, P);
  assert(out.labels.filter(l => /^POC/.test(l.text)).length === 1, 'étiquette POC unique');
  assert(out.lines.filter(l => l.style === 'dashed').length === 3, 'une ligne POC par profil');
  const m2 = load({ profileSessions: 5, 'Session · Masquer la session incomplète du début': false });
  assert(m2.analyze(all, m2.readParams(NQ_CHART_1M)).profiles.length === 4);
  const cell = (label) => out.tables[0].cells.find(c => c[0].text === label);
  assert(cell('POC')[1].text === mod.fmtPrice(A.profiles[0].poc, P), 'tableau : POC');
  assert(cell('VAH / VAL')[1].text === mod.fmtPrice(A.profiles[0].vah, P) + ' / ' + mod.fmtPrice(A.profiles[0].val, P), 'tableau : VAH / VAL');
  assert(cell('Session')[1].text.indexOf('RTH') >= 0 && cell('Supply') && cell('Demand'), 'tableau : session et zones');
});

// ---------------------------------------------------------------- 5. zones
test('ATR = référence de Wilder', () => {
  const mod = load();
  const bars = nqBars(1500, 51, 60000, mod);
  const A = mod.analyze(bars, mod.readParams(NQ_CHART_1M));
  const ref = refAtr(bars, 14);
  for (let i = 13; i < bars.length; i++) near(A.atr[i], ref[i], 1e-9, 'ATR ' + i);
});

test('Zone SUPPLY construite à la main : pivot, connue à p + 4, volume, bords, boîte', () => {
  const mod = load();
  const sc = new Sc(); sc.base(60);
  const p = sc.supplyPivot(105, 500);
  sc.base(10, 100);
  const P = mod.readParams(NQ_CHART_1M);
  const A = mod.analyze(sc.bars, P);
  const sup = sideOf(A, 1);
  assert(sup.length === 1 && sup[0].p === p && sup[0].k === p + 4, 'zone : ' + JSON.stringify(sup.map(z => [z.p, z.k])));
  const z = sup[0], bars = sc.bars;
  assert(z.side === 'SUPPLY' && z.outer === 105 && z.end === -1);
  // volume relatif : moyenne de [p-8, p+4] / moyenne des 20 bougies qui précèdent p-8
  let w = 0; for (let j = p - 8; j <= p + 4; j++) w += bars[j].v;
  let pre = 0; for (let j = p - 28; j < p - 8; j++) pre += bars[j].v;
  near(z.ratio, (w / 13) / (pre / 20), 1e-12, 'ratio');
  // bord intérieur : haut des corps pondéré par le volume sur [p-2, p+2], épaisseur bornée en ATR
  let sv = 0, sx = 0; for (let j = p - 2; j <= p + 2; j++) { sv += bars[j].v; sx += bars[j].v * Math.max(bars[j].o, bars[j].c); }
  const atr = refAtr(bars, 14)[z.k];
  const depth = Math.min(1.5 * atr, Math.max(0.3 * atr, 105 - sx / sv));
  near(z.inner, Math.round((105 - depth) / 0.25) * 0.25, 1e-9, 'bord intérieur');
  assert(z.top === 105 && z.bottom === z.inner && z.top > z.bottom);
  // aucune demande parasite sur ce scénario de pivot haut (côté DEMAND testé par symétrie plus bas)
  // boîte : démarre APRÈS la bougie qui confirme le pivot, jusqu'au bord droit
  const out = mod.buildOutput(A, P);
  const box = out.boxes.find(b => b.text && /^Supply/.test(b.text));
  assert(box && box.x1 === z.k + 0.5 && box.x2 === bars.length - 1 + P.rightPad + 0.5 && box.y1 === 105 && box.y2 === z.bottom, 'boîte : ' + JSON.stringify(box));
  assert(box.text === 'Supply ' + z.ratio.toFixed(1) + '×' && box.bg === P.supplyFill && box.border === P.supplyBorder);
  // sans le ratio dans l'étiquette
  const m2 = load({ 'Zones · Afficher le volume relatif dans l’étiquette': false });
  assert(m2.compute(bars, {}, {}, NQ_CHART_1M).boxes.some(b => b.text === 'Supply'));
});

test('Zone : pivot à faible volume refusé, filtre désactivable, pivot non strict refusé', () => {
  const sc = new Sc(); sc.base(60); sc.supplyPivot(105, 100); sc.base(10);     // volume du pivot = volume moyen
  const mod = load();
  assert(sideOf(mod.analyze(sc.bars, mod.readParams(NQ_CHART_1M)), 1).length === 0, 'ratio 1,0 < 1,2 : refus');
  const m2 = load({ zoneMinVol: 0 });
  assert(sideOf(m2.analyze(sc.bars, m2.readParams(NQ_CHART_1M)), 1).length === 1, 'sans filtre : zone');
  // 2 hauts égaux à moins de 4 bougies : seule la PREMIÈRE est un pivot (strictement plus haute que sa gauche)
  const s2 = new Sc(); s2.base(60); const p = s2.supplyPivot(105, 500); s2.base(10);
  s2.bars[p - 3].h = 105;                                  // égale le pivot, 3 bougies plus tôt
  const z2 = sideOf(mod.analyze(s2.bars, mod.readParams(NQ_CHART_1M)), 1);
  assert(z2.length === 1 && z2[0].p === p - 3, 'égalité : la zone se pose sur la 1re bougie, pas sur la 2e : ' + z2.map(z => z.p));
  // égalité à droite acceptée (« au moins aussi haut »)
  const s3 = new Sc(); s3.base(60); const p3 = s3.supplyPivot(105, 500); s3.base(10);
  s3.bars[p3 + 2].h = 105;
  assert(sideOf(mod.analyze(s3.bars, mod.readParams(NQ_CHART_1M)), 1).length === 1, 'égalité à droite : zone');
  // un pivot trop récent (moins de 4 bougies après) n'existe pas encore
  const s4 = new Sc(); s4.base(60); const p4 = s4.supplyPivot(105, 500); s4.base(3);
  const A4 = mod.analyze(s4.bars.slice(0, p4 + 5), mod.readParams(NQ_CHART_1M));      // p+4 est la dernière bougie (ouverte)
  assert(sideOf(A4, 1).length === 0, 'la bougie p+4 n\'est pas encore close : pas de zone');
  const A5 = mod.analyze(s4.bars.slice(0, p4 + 6), mod.readParams(NQ_CHART_1M));      // p+4 est maintenant close
  assert(sideOf(A5, 1).length === 1 && sideOf(A5, 1)[0].k === p4 + 4, 'zone dès que p+4 est close');
});

test('Zone : épaisseur = bords de corps pondérés par le volume, bornée en ATR', () => {
  const mk = (bodyBars, minD, maxD) => {
    const mod = load({ zoneBodyBars: bodyBars, zoneMinDepthAtr: minD, zoneMaxDepthAtr: maxD });
    const sc = new Sc(); sc.base(60); const p = sc.supplyPivot(105, 500); sc.base(10);
    const A = mod.analyze(sc.bars, mod.readParams(NQ_CHART_1M));
    return { z: sideOf(A, 1)[0], atr: refAtr(sc.bars, 14)[p + 4], bars: sc.bars, p: p };
  };
  // 0 bougie autour : haut du corps de la bougie pivot, mais jamais moins que l'épaisseur minimale
  let r = mk(0, 0, 20);
  near(r.z.top - r.z.bottom, 105 - Math.max(r.bars[r.p].o, r.bars[r.p].c), 1e-9, 'corps du pivot');
  // épaisseur minimale
  r = mk(0, 3, 20); near(r.z.top - r.z.bottom, Math.round(3 * r.atr / 0.25) * 0.25, 1e-9, 'minimum 3 ATR');
  // épaisseur maximale
  r = mk(2, 0, 0.1); near(r.z.top - r.z.bottom, Math.round(0.1 * r.atr / 0.25) * 0.25, 1e-9, 'maximum 0,1 ATR');
  // plafonné aux bougies du pivot : pivotRight = 1 -> au plus 1 bougie autour
  const m = load({ pivotRight: 1, zoneBodyBars: 5 });
  assert(m.readParams(NQ_CHART_1M).zoneBodyBars === 1, 'plafond des bougies utilisées');
  throwsWith(() => load({ zoneMinDepthAtr: 2, zoneMaxDepthAtr: 1 }).readParams(NQ_CHART_1M), 'ILIAN MARKET MAP');
});

test('Zone cassée par une clôture (ou une mèche), expirée, remplacée ou ignorée', () => {
  const mod = load();
  // --- cassée : clôture au-delà du bord extérieur
  const mk = () => { const sc = new Sc(); sc.base(60); const p = sc.supplyPivot(105, 500); sc.base(5, 102); return { sc, p }; };
  let { sc, p } = mk();
  sc.push(104.5, 105.25, 104.25, 104.75, 100);              // mèche au-delà de 105 mais clôture en dessous
  const iWick = sc.bars.length - 1;
  sc.push(104.75, 105.5, 104.5, 105.25, 100);               // clôture au-delà
  const iClose = sc.bars.length - 1;
  sc.base(5, 102);
  let A = mod.analyze(sc.bars, mod.readParams(NQ_CHART_1M));
  let z = sideOf(A, 1)[0];
  assert(z.end === iClose && z.endReason === 'broken', 'clôture : ' + z.end + ' ' + z.endReason + ' attendu ' + iClose);
  const mw = load({ 'Zones · Zone cassée par': 'wick' });
  z = sideOf(mw.analyze(sc.bars, mw.readParams(NQ_CHART_1M)), 1)[0];
  assert(z.end === iWick && z.endReason === 'broken', 'mèche : ' + z.end + ' attendu ' + iWick);
  // clôture exactement sur le bord : pas cassée
  ({ sc, p } = mk()); sc.push(104.75, 105.25, 104.5, 105, 100); sc.base(3, 102);
  z = sideOf(mod.analyze(sc.bars, mod.readParams(NQ_CHART_1M)), 1)[0];
  assert(z.end === -1, 'clôture = bord : zone vivante');
  // --- la bougie qui confirme le pivot ne casse jamais sa propre zone ; la bougie en cours non plus
  ({ sc, p } = mk());
  sc.push(104.75, 108, 104.5, 107.5, 100);                  // bougie en cours (dernière) qui casse largement
  A = mod.analyze(sc.bars, mod.readParams(NQ_CHART_1M));
  assert(sideOf(A, 1)[0].end === -1, 'la bougie en cours ne casse rien');
  // --- expirée après zoneMaxAge bougies
  ({ sc, p } = mk()); sc.base(30, 102);
  const me = load({ zoneMaxAge: 10 });
  z = sideOf(me.analyze(sc.bars, me.readParams(NQ_CHART_1M)), 1)[0];
  assert(z.endReason === 'expired' && z.end === z.k + 11, 'expiration : ' + z.end + ' ' + z.endReason + ' k=' + z.k);
  z = sideOf(mod.analyze(sc.bars, mod.readParams(NQ_CHART_1M)), 1)[0];
  assert(z.end === -1, 'durée de vie par défaut : 300 bougies');
  // --- remplacée par une zone voisine plus fournie ; ignorée si la voisine existante l'est davantage
  const two = (v1, v2) => { const s = new Sc(); s.base(60); const p1 = s.supplyPivot(105, v1); s.base(30); const p2 = s.supplyPivot(105.5, v2); s.base(10); return { s, p1, p2 }; };
  let t = two(500, 900);
  A = mod.analyze(t.s.bars, mod.readParams(NQ_CHART_1M));
  let sup = sideOf(A, 1);
  assert(sup.length === 2 && sup[0].endReason === 'replaced' && sup[0].end === sup[1].k && sup[1].end === -1, 'remplacement : ' + JSON.stringify(sup.map(q => [q.p, q.end, q.endReason])));
  t = two(900, 500);
  A = mod.analyze(t.s.bars, mod.readParams(NQ_CHART_1M));
  sup = sideOf(A, 1);
  assert(sup.length === 1 && sup[0].p === t.p1 && sup[0].end === -1, 'la plus fournie reste : ' + sup.length);
  // zones qui ne se chevauchent pas : les deux vivent
  const far = new Sc(); far.base(60); far.supplyPivot(112, 500); far.base(30); far.supplyPivot(105, 500); far.base(10);
  sup = sideOf(mod.analyze(far.bars, mod.readParams(NQ_CHART_1M)), 1);
  assert(sup.length === 2 && sup.every(q => q.end === -1), 'zones séparées');
});

test('Zones affichées : nombre par côté, zones terminées en option', () => {
  const sc = new Sc(); sc.base(60);
  for (const h of [126, 119, 112, 105]) { sc.supplyPivot(h, 500); sc.base(30); }
  const P = (ov) => { const m = load(ov); return { m, P: m.readParams(NQ_CHART_1M) }; };
  let { m, P: p } = P({});
  let A = m.analyze(sc.bars, p);
  const act = A.zones.filter(z => z.d > 0 && z.end < 0);
  assert(act.length === 4, 'quatre zones vivantes');
  let shown = m.shownZones(A, p).filter(z => z.d > 0);
  assert(shown.length === 2 && shown[0].k > shown[1].k && shown[0] === act[3], 'les 2 plus récentes');
  ({ m, P: p } = P({ zonesPerSide: 3 }));
  assert(m.shownZones(m.analyze(sc.bars, p), p).filter(z => z.d > 0).length === 3);
  // terminées : on casse la zone 105 (clôture au-dessus)
  const s2 = new Sc(); s2.base(60); s2.supplyPivot(105, 500); s2.base(5, 102); s2.push(104.5, 106, 104.5, 105.75, 100); s2.base(10, 102);
  ({ m, P: p } = P({}));
  let out = m.compute(s2.bars, {}, {}, NQ_CHART_1M);
  assert(!out.boxes.some(b => /cassée/.test(b.text || '')), 'terminées masquées par défaut');
  ({ m, P: p } = P({ 'Zones · Afficher aussi les zones terminées (cassées, expirées, remplacées)': true }));
  A = m.analyze(s2.bars, p); out = m.buildOutput(A, p);
  const eb = out.boxes.find(b => /cassée/.test(b.text || ''));
  const z = A.zones.find(q => q.d > 0);
  assert(eb && eb.x1 === z.k + 0.5 && eb.x2 === z.end + 0.5 && /^Supply .*· cassée$/.test(eb.text), 'zone terminée : ' + JSON.stringify(eb));
});

test('Symétrie : une zone DEMAND est le miroir exact d\'une zone SUPPLY', () => {
  const mod = load();
  for (const [bars, chart, K] of [[nqBars(6000, 61, 60000, mod), NQ_CHART_1M, 42000], [gcBars(3000, 62, 300000, mod), GC_CHART_5M, 5300], [nqBars(2500, 63, 300000, mod), NQ_CHART_5M, 42000]]) {
    const mir = bars.map(b => ({ time: b.time, o: K - b.o, h: K - b.l, l: K - b.h, c: K - b.c, v: b.v }));
    const A = mod.analyze(bars, mod.readParams(chart)), B = mod.analyze(mir, mod.readParams(chart));
    assert(A.zones.length > 20, 'assez de zones : ' + A.zones.length);
    assert(A.zones.length === B.zones.length, 'même nombre de zones : ' + A.zones.length + ' vs ' + B.zones.length);
    for (let q = 0; q < A.zones.length; q++) {
      const a = A.zones[q], b = B.zones[q];
      assert(a.d === -b.d && a.p === b.p && a.k === b.k && a.end === b.end && a.endReason === b.endReason, 'zone ' + q);
      near(a.outer, K - b.outer, 1e-9); near(a.inner, K - b.inner, 1e-9); near(a.ratio, b.ratio, 1e-12);
      near(a.top, K - b.bottom, 1e-9); near(a.bottom, K - b.top, 1e-9);
    }
  }
});

test('Pas de repaint : les zones, la VWAP et les profils passés ne changent pas quand de nouvelles bougies arrivent', () => {
  const mod = load({ profileSessions: 5 });
  for (const [bars, chart] of [[nqBars(5200, 71, 60000, mod), NQ_CHART_1M], [gcBars(1800, 72, 300000, mod), GC_CHART_5M]]) {
    const P = mod.readParams(chart);
    const full = mod.analyze(bars, P);
    const fullOut = mod.buildOutput(full, P);
    let checked = 0;
    for (let m = 400; m < bars.length - 1; m += Math.floor(bars.length / 23)) {
      const cut = bars.slice(0, m);
      const A = mod.analyze(cut, P);
      const last = m - 2;                                          // dernière bougie close (la suivante est la bougie en cours)
      const expected = full.zones.filter(z => z.k <= last);
      assert(A.zones.length === expected.length, 'zones à m=' + m + ' : ' + A.zones.length + ' vs ' + expected.length);
      for (let q = 0; q < expected.length; q++) {
        const a = A.zones[q], e = expected[q];
        assert(a.p === e.p && a.k === e.k && a.d === e.d && a.outer === e.outer && a.inner === e.inner && a.ratio === e.ratio, 'création de la zone ' + q);
        const endExpected = e.end >= 0 && e.end <= last ? e.end : -1;
        assert(a.end === endExpected, 'fin de la zone ' + q + ' à m=' + m + ' : ' + a.end + ' vs ' + endExpected);
      }
      for (let i = 0; i < m; i++) { if (isNaN(full.vwap[i])) assert(isNaN(A.vwap[i])); else assert(A.vwap[i] === full.vwap[i], 'VWAP ' + i); }
      const out = mod.buildOutput(A, P);
      for (let i = 0; i < m; i++) assert(out.plots[0].values[i] === fullOut.plots[0].values[i], 'courbe VWAP ' + i);
      // profil d'une séance terminée = identique quand la séance est complète dans la coupe
      for (const pr of A.profiles) {
        if (pr.current) continue;
        const ref = full.profiles.find(q => q.session.first === pr.session.first) || mod.computeProfile(full, P, full.sessions[pr.session.id]);
        assert(ref.poc === pr.poc && ref.vah === pr.vah && ref.val === pr.val && ref.rows.length === pr.rows.length, 'profil passé stable');
      }
      checked++;
    }
    assert(checked >= 15, 'coupes testées : ' + checked);
  }
});

test('La bougie en cours ne crée ni ne casse aucune zone ; mode horloge : elle compte une fois close', () => {
  const mod = load();
  const sc = new Sc(); sc.base(60); const p = sc.supplyPivot(105, 500); sc.base(10, 102);
  const P = mod.readParams(NQ_CHART_1M);
  const before = mod.analyze(sc.bars, P);
  const wild = sc.bars.slice(); wild[wild.length - 1] = { time: wild[wild.length - 1].time, o: 102, h: 140, l: 60, c: 130, v: 9999 };
  const after = mod.analyze(wild, P);
  assert(JSON.stringify(after.zones) === JSON.stringify(before.zones), 'zones indépendantes de la bougie en cours');
  // mode horloge : la dernière bougie est close si l'heure dépasse sa fin ; sinon elle reste ouverte
  const mc = load({ 'Session · Dernière bougie': 'clock' });
  const Pc = mc.readParams(NQ_CHART_1M);
  const realNow = Date.now;
  try {
    const tLast = wild[wild.length - 1].time.getTime();
    Date.now = () => tLast + 59999;
    assert(mc.analyze(wild, Pc).zones.every(z => z.end === -1), 'bougie encore ouverte : rien');
    Date.now = () => tLast + 60000;
    const z = mc.analyze(wild, Pc).zones.find(q => q.d > 0 && q.p === p);
    assert(z && z.end === wild.length - 1 && z.endReason === 'broken', 'bougie close : la zone est cassée');
    // un pivot confirmé exactement par la dernière bougie
    const cut = sc.bars.slice(0, p + 5);
    Date.now = () => cut[cut.length - 1].time.getTime() + 60000;
    assert(sideOf(mc.analyze(cut, Pc), 1).length === 1, 'pivot confirmé par la dernière bougie close');
    Date.now = () => cut[cut.length - 1].time.getTime() + 1000;
    assert(sideOf(mc.analyze(cut, Pc), 1).length === 0, 'même bougie encore ouverte : pas de zone');
  } finally { Date.now = realNow; }
});

// ---------------------------------------------------------------- 6. robustesse
test('Données : formats de date, volume absent, bougies invalides, tick et instrument', () => {
  const mod = load();
  const sc = new Sc(); sc.base(50);
  const ref = mod.compute(sc.bars, {}, {}, NQ_CHART_1M);
  const as = (f) => mod.compute(sc.bars.map(b => Object.assign({}, b, { time: f(b.time) })), {}, {}, NQ_CHART_1M);
  for (const f of [d => d.getTime(), d => d.toISOString()]) {
    assert(JSON.stringify(as(f).plots[0].values) === JSON.stringify(ref.plots[0].values), 'format de date');
  }
  throwsWith(() => mod.compute(sc.bars.map(b => Object.assign({}, b, { v: 0 })), {}, {}, NQ_CHART_1M), 'ILIAN MARKET MAP : aucune bougie ne contient de volume');
  throwsWith(() => mod.compute(sc.bars.map(b => { const c = Object.assign({}, b); delete c.v; return c; }), {}, {}, NQ_CHART_1M), 'volume');
  throwsWith(() => mod.compute([Object.assign({}, sc.bars[0], { c: NaN }), sc.bars[1]], {}, {}, NQ_CHART_1M), 'illisible');
  // quelques bougies sans volume : ignorées, pas d'erreur
  const holes = sc.bars.map((b, i) => i % 7 === 0 ? Object.assign({}, b, { v: 0 }) : b);
  assert(mod.compute(holes, {}, {}, NQ_CHART_1M).plots[0].values.length === 50);
  // tick : graphique > préréglage du symbole > valeur manuelle
  const noTick = (c) => mod.readParams(Object.assign({}, c, { tickSize: undefined }));
  assert(noTick(NQ_CHART_1M).tick === 0.25 && noTick(GC_CHART_1M).tick === 0.1 && noTick(GC_CHART_1M).decimals === 1);
  assert(mod.readParams(Object.assign({}, NQ_CHART_1M, { tickSize: 0.5 })).tick === 0.5);
  const odd = { symbol: 'XYZ', timeframeMs: 60000 };
  assert(mod.readParams(odd).tick === 0.25, 'tick manuel par défaut');
  assert(load({ manualTick: 0.01 }).readParams(odd).tick === 0.01 && load({ manualTick: 0.01 }).readParams(odd).decimals === 2);
  throwsWith(() => load({ valueAreaPct: 0 }).readParams(NQ_CHART_1M), 'Value Area');
  throwsWith(() => load({ valueAreaPct: 150 }).readParams(NQ_CHART_1M), 'Value Area');
  // contexte absent : compute ne plante pas et s'appuie sur hp.chart
  assert(mod.compute(sc.bars, {}, { chart: NQ_CHART_1M }, undefined).plots.length === 1);
});

test('Sorties NQ / GC en 1 et 5 min : sous les plafonds Hyperprop, toutes les coordonnées finies', () => {
  const mod = load({ 'Zones · Afficher aussi les zones terminées (cassées, expirées, remplacées)': true, profileSessions: 5, 'Affichage · Tableau récapitulatif': true, 'Value Area · Afficher VAH et VAL': true });
  const cases = [['NQ 1m', nqBars(20000, 81, 60000, mod), NQ_CHART_1M], ['NQ 5m', nqBars(5000, 82, 300000, mod), NQ_CHART_5M],
    ['GC 1m', gcBars(20000, 83, 60000, mod), GC_CHART_1M], ['GC 5m', gcBars(5000, 84, 300000, mod), GC_CHART_5M]];
  for (const [name, bars, chart] of cases) {
    const out = mod.compute(bars, {}, { chart }, chart);
    assert(out.boxes.length <= 2000, name + ' : boîtes ' + out.boxes.length);
    assert(out.lines.length <= 100 && out.labels.length <= 100 && out.tables.length === 1, name + ' : lignes/étiquettes');
    const nz = out.boxes.filter(b => b.text).length;
    assert(nz <= 100 + 4, name + ' : zones ' + nz);
    for (const b of out.boxes) {
      assert([b.x1, b.x2, b.y1, b.y2].every(Number.isFinite) && b.x2 > b.x1 && b.y1 > b.y2, name + ' : boîte invalide ' + JSON.stringify(b));
      assert(typeof b.bg === 'string' && typeof b.border === 'string');
    }
    for (const l of out.lines) assert([l.x1, l.x2, l.y1, l.y2].every(Number.isFinite) && ['solid', 'dashed', 'dotted'].indexOf(l.style) >= 0, name + ' : ligne');
    for (const l of out.labels) assert([l.x, l.y].every(Number.isFinite) && typeof l.text === 'string' && l.text.length > 0 && l.anchor === 'right', name + ' : étiquette');
    assert(out.plots.length === 1 && out.plots[0].values.length === bars.length && out.plots[0].values.every(v => v === null || Number.isFinite(v)), name + ' : courbe');
    console.log('    ' + name + ' : ' + out.boxes.length + ' boîtes (' + nz + ' zones), ' + out.lines.length + ' lignes, ' + out.labels.length + ' étiquettes');
  }
});

test('Performance : 20 000 et 60 000 bougies 1 min bien sous le budget de 5 000 ms', () => {
  const mod = load({ profileSessions: 5 });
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
