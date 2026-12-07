#!/usr/bin/env node
// =============================================================================
//  Tests hors plateforme du script Hyperprop "ILIAN VWAP MR PRO" (étape 1).
//  Lancer :  node tests/test_vwap_bandes.js            (Node 18+, aucune dépendance)
//
//  Le script est chargé tel qu'il sera collé dans Hyperprop, puis comparé à une
//  référence INDÉPENDANTE : sessions calculées avec Intl (base de fuseaux IANA
//  "America/New_York") au lieu de la règle d'heure d'été codée dans le script,
//  et VWAP/σ en deux passes au lieu de l'algorithme incrémental.
//  Bougies au format documenté par Hyperprop : { time: Date, o, h, l, c, v }.
//  Les réglages input.* sont simulés : chaque déclaration renvoie sa valeur par défaut,
//  et les tests passent leurs propres valeurs par computeWithSettings.
// =============================================================================
'use strict';
const fs = require('fs');
const path = require('path');

const SCRIPT = path.join(__dirname, '..', 'outils', 'ilian_vwap_bandes.js');
const SOURCE = fs.readFileSync(SCRIPT, 'utf8');

const DECLS = [];
const INPUT = {};
for (const kind of ['int', 'float', 'bool', 'color', 'string', 'select', 'source']) {
  INPUT[kind] = (label, def, extra) => { DECLS.push({ kind, label, def, extra }); return def; };
}
function load(src) {
  return new Function('input', src + '\nreturn { compute, computeWithSettings, currentSettings, computeVwap, sessionOf, usEasternOffsetMinutes, DEFAULTS };')(INPUT);
}
const S = load(SOURCE);
// Équivalent de compute() avec des réglages modifiés (ce que fait le panneau de réglages).
function run(M, bars, overrides) { return M.computeWithSettings(bars, Object.assign(M.currentSettings(), overrides || {})); }
const at = (b, t) => Object.assign({}, b, { t, time: new Date(t) });

let passed = 0, failed = 0;
const notes = [];
function test(name, fn) {
  try { fn(); passed++; console.log('  [OK]    ' + name); }
  catch (e) { failed++; console.log('  [ÉCHEC] ' + name + '\n          ' + String(e.message).replace(/\n/g, '\n          ')); }
}
function section(t) { console.log('\n== ' + t); }
function assert(c, m) { if (!c) throw new Error(m); }
function close(exp, act, tol, what) {
  if (exp === null || act === null || !(Math.abs(exp - act) <= tol))
    throw new Error(`${what} : attendu ${exp}, obtenu ${act}`);
}

// ------------------------------------------------------------- référence (Intl)
const nyFmt = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York', hourCycle: 'h23',
  year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit'
});
function nyParts(utcMs) {
  const p = {};
  for (const x of nyFmt.formatToParts(new Date(utcMs))) p[x.type] = x.value;
  return { y: +p.year, mo: +p.month, d: +p.day, h: +p.hour, mi: +p.minute };
}
function nyOffsetMin(utcMs) {
  const p = nyParts(utcMs);
  return Math.round((Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi) - Math.floor(utcMs / 60000) * 60000) / 60000);
}
// Clé de session de référence : date (heure de NY) de l'instant décalé du début de session.
function refSession(utcMs, startMin, endMin) {
  const p = nyParts(utcMs);
  const minuteOfDay = p.h * 60 + p.mi;
  const len = ((endMin - startMin) % 1440 + 1440) % 1440 || 1440;
  const into = ((minuteOfDay - startMin) % 1440 + 1440) % 1440;
  const dayUtc = Date.UTC(p.y, p.mo - 1, p.d) / 86400000 - (minuteOfDay < startMin ? 1 : 0);
  return { inSession: into < len, key: dayUtc };
}
function price(b, src) {
  if (src === 'close') return b.c;
  if (src === 'hl2') return (b.h + b.l) / 2;
  if (src === 'ohlc4') return (b.o + b.h + b.l + b.c) / 4;
  return (b.h + b.l + b.c) / 3;
}
function reference(bars, startMin, endMin, src = 'hlc3', m = [1, 2, 3]) {
  const res = [];
  let acc = [], key = null, active = false;
  for (const b of bars) {
    const s = refSession(b.t, startMin, endMin);
    if (!s.inSession) { active = false; res.push(null); continue; }
    let start = false;
    if (!active || s.key !== key) { acc = []; key = s.key; active = true; start = true; }
    if (b.v > 0) acc.push([price(b, src), b.v]);
    if (!acc.length) { res.push(null); continue; }
    const sw = acc.reduce((a, [, w]) => a + w, 0);
    const mean = acc.reduce((a, [p, w]) => a + p * w, 0) / sw;
    const sd = Math.sqrt(acc.reduce((a, [p, w]) => a + w * (p - mean) ** 2, 0) / sw);
    res.push({ vwap: mean, sigma: sd, start, up: m.map(k => mean + k * sd), dn: m.map(k => mean - k * sd) });
  }
  return res;
}

// ------------------------------------------------------------- données synthétiques
// Bougies 1 min (ouverture horodatée, ms UTC) sur la session CME : 18:00 -> 17:00 heure de NY,
// fermée du vendredi 17:00 au dimanche 18:00. Quelques minutes sans transaction (absentes)
// et quelques bougies à volume nul.
function makeBars(fromUtc, toUtc, seed, periodMin = 1) {
  let x = seed >>> 0;
  const rnd = () => ((x = (Math.imul(x, 1664525) + 1013904223) >>> 0) / 4294967296);
  const bars = [];
  let p = 21000;
  for (let t = fromUtc; t < toUtc; t += periodMin * 60000) {
    const q = nyParts(t);
    const dow = new Date(Date.UTC(q.y, q.mo - 1, q.d)).getUTCDay();
    const mod = q.h * 60 + q.mi;
    const closed = (mod >= 17 * 60 && mod < 18 * 60) || dow === 6 || (dow === 5 && mod >= 17 * 60) || (dow === 0 && mod < 18 * 60);
    if (closed) continue;
    if (rnd() < 0.03) continue;                       // minute sans transaction
    const o = p;
    const moves = Array.from({ length: 6 }, () => Math.round((rnd() - 0.5) * 12) * 0.25);
    let h = o, l = o, c = o;
    for (const d of moves) { c += d; h = Math.max(h, c); l = Math.min(l, c); }
    p = c;
    const v = rnd() < 0.01 ? 0 : 1 + Math.floor(-Math.log(1 - rnd()) * 40);
    bars.push({ t, time: new Date(t), o, h, l, c, v });
  }
  return bars;
}

const ny = (y, mo, d, h, mi) => {               // instant UTC d'une heure de New York
  let guess = Date.UTC(y, mo - 1, d, h, mi) + 300 * 60000;
  for (let k = 0; k < 3; k++) guess = Date.UTC(y, mo - 1, d, h, mi) - nyOffsetMin(guess) * 60000;
  return guess;
};

// Semaine du passage à l'heure d'été (8 mars 2026) et à l'heure d'hiver (1er novembre 2026).
const barsMarch = makeBars(ny(2026, 3, 4, 18, 0), ny(2026, 3, 11, 12, 0), 1);
const barsNov = makeBars(ny(2026, 10, 28, 18, 0), ny(2026, 11, 4, 12, 0), 2);
const bars5 = makeBars(ny(2026, 3, 4, 18, 0), ny(2026, 3, 11, 12, 0), 3, 5);
notes.push(`Données : ${barsMarch.length} + ${barsNov.length} bougies 1 min, ${bars5.length} bougies 5 min, autour des changements d'heure US 2026.`);

const GLOBEX = [18 * 60, 17 * 60], RTH = [9 * 60 + 30, 16 * 60], GC_RTH = [8 * 60 + 20, 13 * 60 + 30];

function checkAgainstReference(bars, win, inputs, src = 'hlc3', m = [1, 2, 3]) {
  const res = S.computeVwap(bars, { sessionStartMin: win[0], sessionEndMin: win[1], priceSource: src, m1: m[0], m2: m[1], m3: m[2] });
  const ref = reference(bars, win[0], win[1], src, m);
  let checked = 0;
  for (let i = 0; i < bars.length; i++) {
    if (ref[i] === null) { assert(res.vwap[i] === null, `bougie ${i} : valeur hors session`); continue; }
    if (res.partial[i]) continue;
    close(ref[i].vwap, res.vwap[i], 1e-8, `VWAP bougie ${i}`);
    close(ref[i].sigma, res.sigma[i], 1e-8, `σ bougie ${i}`);
    for (let k = 0; k < 3; k++) {
      close(ref[i].up[k], [res.up1, res.up2, res.up3][k][i], 1e-8, `bande +${k + 1} bougie ${i}`);
      close(ref[i].dn[k], [res.dn1, res.dn2, res.dn3][k][i], 1e-8, `bande -${k + 1} bougie ${i}`);
    }
    assert(ref[i].start === res.sessionStart[i], `début de session différent bougie ${i} (${new Date(bars[i].t).toISOString()})`);
    checked++;
  }
  return { res, checked };
}

// =============================================================================
section('0. Contrat Hyperprop Script');
test('Réglages déclarés par input.* : libellés uniques, défauts valides, compute(bars, inputs, hp, chart)', () => {
  const labels = new Set(), keys = new Set();
  const slug = l => l.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  for (const d of DECLS) {
    assert(!labels.has(d.label), 'libellé en double : ' + d.label); labels.add(d.label);
    const key = (d.kind === 'int' || d.kind === 'float') && d.extra && d.extra.key ? d.extra.key : slug(d.label);
    assert(!keys.has(key), 'clé en double : ' + key); keys.add(key);
    if (d.kind === 'select') assert(d.extra.some(c => (c.value || c) === d.def), 'défaut absent des choix : ' + d.label);
    if (d.kind === 'int' || d.kind === 'float') assert(d.def >= d.extra.min && d.def <= d.extra.max, 'défaut hors bornes : ' + d.label);
  }
  assert(DECLS.length === 27, 'nombre de réglages : ' + DECLS.length);
  assert(/^function compute\(bars, inputs, hp, chart\)/m.test(SOURCE), 'signature de compute');
  const out = S.compute(barsMarch, {}, {}, { symbol: 'NQZ6', tickSize: 0.25 });
  assert(out.plots.length === 7, 'compute() avec les réglages déclarés');
  const code = SOURCE.replace(/\/\/.*$/gm, '');
  for (const re of [/\bnew\s+Function\b/, /\beval\s*\(/, /\bwindow\b/, /\bdocument\b/, /\bfetch\s*\(/, /\bsetTimeout\b/, /\basync\b/])
    assert(!re.test(code), 'API interdite dans le bac à sable : ' + re);
});

section('1. Heure de New York (règle codée dans le script vs base IANA)');
test('Décalage horaire = Intl pour chaque heure de 2024 à 2030', () => {
  for (let t = Date.UTC(2024, 0, 1); t < Date.UTC(2031, 0, 1); t += 3600000) {
    const a = S.usEasternOffsetMinutes(t), b = nyOffsetMin(t);
    if (a !== b) throw new Error(`${new Date(t).toISOString()} : script ${a}, Intl ${b}`);
  }
});

section('2. VWAP de session CME (18:00 heure de New York)');
test('Mars 2026 (passage à l\'heure d\'été) : VWAP, σ, bandes, débuts de session = référence', () => {
  const { res, checked } = checkAgainstReference(barsMarch, GLOBEX);
  const starts = barsMarch.filter((b, i) => res.sessionStart[i]).map(b => nyParts(b.t));
  assert(starts.every(p => p.h === 18 && p.mi <= 2), 'chaque session doit commencer vers 18:00 heure de NY : ' + JSON.stringify(starts));
  notes.push(`Mars : ${checked} bougies vérifiées, ${starts.length} débuts de session, tous à 18:00 (NY).`);
});
test('Novembre 2026 (retour à l\'heure d\'hiver) : identique à la référence', () => checkAgainstReference(barsNov, GLOBEX));
test('Bougies 5 min : identique à la référence', () => checkAgainstReference(bars5, GLOBEX));
test('Prix représentatif close / ohlc4 / hl2', () => {
  for (const src of ['close', 'ohlc4', 'hl2']) checkAgainstReference(barsMarch, GLOBEX, {}, src);
});
test('Multiplicateurs 0,5 / 1,5 / 2,5', () => checkAgainstReference(barsMarch, GLOBEX, {}, 'hlc3', [0.5, 1.5, 2.5]));
test('Pause 17:00-18:00 et week-end : nouvelle session après chaque reprise', () => {
  const { res } = checkAgainstReference(barsMarch, GLOBEX);
  for (let i = 1; i < barsMarch.length; i++) {
    const gapMin = (barsMarch[i].t - barsMarch[i - 1].t) / 60000;
    if (gapMin >= 60) assert(res.sessionStart[i], `reprise après ${gapMin} min sans nouvelle session (${new Date(barsMarch[i].t).toISOString()})`);
  }
});

section('3. Autres fenêtres de session');
test('RTH actions US 09:30-16:00 : null hors séance, remise à zéro chaque jour', () => {
  const { res, checked } = checkAgainstReference(barsMarch, RTH);
  assert(checked > 0, 'aucune bougie RTH vérifiée');
  barsMarch.forEach((b, i) => {
    const p = nyParts(b.t), mod = p.h * 60 + p.mi;
    if (mod < 570 || mod >= 960) assert(res.vwap[i] === null, `valeur hors RTH à ${p.h}:${p.mi}`);
  });
});
test('Fenêtre libre GC 08:20-13:30', () => checkAgainstReference(barsMarch, GC_RTH));
test('Fenêtre libre passant minuit 20:00-02:00', () => checkAgainstReference(barsNov, [20 * 60, 2 * 60]));
test('Réglage session via inputs (compute complet)', () => {
  const out = run(S, barsMarch, { session: 'custom', customStart: '08:20', customEnd: '13:30' });
  const res = S.computeVwap(barsMarch, { sessionStartMin: 500, sessionEndMin: 810, priceSource: 'hlc3', m1: 1, m2: 2, m3: 3 });
  const vw = out.plots[0].values;
  barsMarch.forEach((b, i) => { if (res.vwap[i] === null) assert(vw[i] === null, 'valeur hors fenêtre'); });
});

section('4. Absence de repaint et de fuite du futur');
test('Calcul sur bougies tronquées à k = calcul complet à k (bit à bit)', () => {
  const full = run(S, barsMarch, {});
  for (const k of [1, 2, 3, 60, 1380, 1381, 2000, Math.floor(barsMarch.length / 2), barsMarch.length - 1]) {
    const part = run(S, barsMarch.slice(0, k), {});
    for (let p = 0; p < full.plots.length; p++)
      assert(full.plots[p].values[k - 1] === part.plots[p].values[k - 1],
        `plot ${p} bougie ${k - 1} dépend de données postérieures`);
  }
});
test('Bougie en cours modifiée : seules ses propres valeurs changent', () => {
  const a = run(S, barsMarch, {});
  const live = barsMarch.slice();
  const last = Object.assign({}, live[live.length - 1]);
  last.h += 10; last.c += 7; last.v += 500;
  live[live.length - 1] = last;
  const b = run(S, live, {});
  for (let p = 0; p < a.plots.length; p++)
    for (let i = 0; i < live.length - 1; i++)
      assert(a.plots[p].values[i] === b.plots[p].values[i], `bougie close ${i} modifiée`);
  assert(a.plots[0].values[live.length - 1] !== b.plots[0].values[live.length - 1], 'la bougie en cours doit suivre ses données');
});
test('Ajout de nouvelles bougies : l\'historique ne bouge pas', () => {
  const a = run(S, barsMarch.slice(0, 3000), {});
  const b = run(S, barsMarch.slice(0, 3500), {});
  for (let p = 0; p < a.plots.length; p++)
    for (let i = 0; i < 3000; i++) assert(a.plots[p].values[i] === b.plots[p].values[i], `bougie ${i} modifiée`);
});

section('5. Affichage');
test('1re bougie de session non tracée (option), calcul interne intact', () => {
  const out = run(S, barsMarch, {});
  const res = S.computeVwap(barsMarch, { sessionStartMin: 1080, sessionEndMin: 1020, priceSource: 'hlc3', m1: 1, m2: 2, m3: 3 });
  barsMarch.forEach((b, i) => {
    if (res.sessionStart[i] && !res.partial[i]) {
      assert(out.plots[0].values[i] === null && res.vwap[i] !== null, 'connecteur non coupé');
      if (i + 1 < barsMarch.length && !res.sessionStart[i + 1]) assert(out.plots[0].values[i + 1] !== null, '2e bougie absente');
    }
  });
  const keep = run(S, barsMarch, { hideSessionConnector: false });
  const firstFull = barsMarch.findIndex((b, i) => res.sessionStart[i] && !res.partial[i]);
  assert(keep.plots[0].values[firstFull] === res.vwap[firstFull], 'option désactivée : la 1re bougie doit être tracée');
});
test('Masquage individuel des lignes (booléens ou textes "false")', () => {
  const out = run(S, barsMarch, { showUpper2: false, showLower3: 'false', showVwap: false });
  const titles = out.plots.map(p => p.title);
  assert(titles.length === 4 && !titles.includes('VWAP') && !titles.includes('VWAP +2σ') && !titles.includes('VWAP -3σ'), 'titres : ' + titles);
});
test('Format de sortie identique au RSI intégré : { plots: [{ title, values, color, width }] }', () => {
  const out = run(S, barsMarch, {});
  assert(Object.keys(out).join() === 'plots', 'clés : ' + Object.keys(out));
  assert(out.plots.length === 7, '7 tracés attendus');
  for (const p of out.plots) {
    assert(Object.keys(p).join() === 'title,values,color,width', 'clés de tracé : ' + Object.keys(p));
    assert(p.values.length === barsMarch.length, 'longueur des valeurs');
    assert(p.values.every(v => v === null || Number.isFinite(v)), 'valeur non numérique');
  }
});

section('6. Données et robustesse');
test('Session incomplète au début des données : masquée, sessions suivantes intactes', () => {
  const cut = barsMarch.slice(200);                    // commence en pleine session
  const res = S.computeVwap(cut, { sessionStartMin: 1080, sessionEndMin: 1020, priceSource: 'hlc3', m1: 1, m2: 2, m3: 3 });
  assert(res.partial[0] === true, 'session incomplète non détectée');
  const out = run(S, cut, {});
  const nextStart = cut.findIndex((b, i) => i > 0 && res.sessionStart[i]);
  assert(out.plots[0].values.slice(0, nextStart).every(v => v === null), 'session incomplète tracée');
  assert(out.plots[0].values[nextStart + 1] !== null, 'session suivante absente');
  const full = S.computeVwap(barsMarch, { sessionStartMin: 1080, sessionEndMin: 1020, priceSource: 'hlc3', m1: 1, m2: 2, m3: 3 });
  assert(full.partial[0] === false, 'faux positif : données commençant à 18:00');
});
test('Heure en Date (format documenté), en millisecondes, en secondes ou ancien champ t : mêmes résultats', () => {
  const sec = barsMarch.map(b => ({ time: b.t / 1000, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v }));
  const ms = barsMarch.map(b => ({ time: b.t, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v }));
  const old = barsMarch.map(b => ({ t: b.t, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v }));
  for (const alt of [ms, old]) {
    const x = run(S, barsMarch, {}), y = run(S, alt, {});
    for (let p = 0; p < x.plots.length; p++) assert(x.plots[p].values.every((v, i) => v === y.plots[p].values[i]), 'différence Date / nombre');
  }
  const a = run(S, barsMarch, {}), b = run(S, sec, {});
  for (let p = 0; p < a.plots.length; p++) assert(a.plots[p].values.every((v, i) => v === b.plots[p].values[i]), 'différence s/ms');
});
test('Horodatage = clôture (TIME_IS_BAR_OPEN = false) : session décalée d\'une bougie', () => {
  const S2 = load(SOURCE.replace('var TIME_IS_BAR_OPEN = true;', 'var TIME_IS_BAR_OPEN = false;'));
  const shifted = barsMarch.map(b => at(b, b.t + 60000));
  const a = run(S, barsMarch, {}), b = run(S2, shifted, {});
  for (let p = 0; p < a.plots.length; p++) assert(a.plots[p].values.every((v, i) => v === b.plots[p].values[i]), 'convention clôture incohérente');
});
test('Horodatage = clôture : chaque préfixe donne les mêmes valeurs (aucune estimation tirée du futur)', () => {
  const S2 = load(SOURCE.replace('var TIME_IS_BAR_OPEN = true;', 'var TIME_IS_BAR_OPEN = false;'));
  const shifted = bars5.map(b => at(b, b.t + 5 * 60000));
  const full = run(S2, shifted, { hideSessionConnector: false, hidePartialSession: false });
  for (let k = 1; k <= 300; k++) {
    const part = run(S2, shifted.slice(0, k), { hideSessionConnector: false, hidePartialSession: false });
    for (let p = 0; p < full.plots.length; p++)
      assert(part.plots[p].values[k - 1] === full.plots[p].values[k - 1], `préfixe ${k}, tracé ${p}`);
  }
});
test('Volume absent ou champ manquant : erreur explicite (jamais de valeur inventée)', () => {
  const bad = barsMarch.slice(0, 10).map(b => ({ time: b.time, o: b.o, h: b.h, l: b.l, c: b.c, volume: b.v }));
  let msg = '';
  try { run(S, bad, {}); } catch (e) { msg = e.message; }
  assert(/volume/.test(msg), 'message attendu, obtenu : ' + msg);
  const noClose = barsMarch.slice(0, 10).map(b => ({ time: b.time, o: b.o, h: b.h, l: b.l, v: b.v }));
  msg = '';
  try { run(S, noClose, {}); } catch (e) { msg = e.message; }
  assert(/champ "c"/.test(msg), 'message attendu, obtenu : ' + msg);
});
test('Réglages invalides : erreurs explicites', () => {
  const cases = [{ session: 'xyz' }, { session: 'custom', customStart: '25:00' }, { priceSource: 'vwap' }, { bandMultiplier2: -1 }];
  for (const c of cases) {
    let thrown = false;
    try { run(S, barsMarch.slice(0, 50), c); } catch (e) { thrown = /^ILIAN VWAP/.test(e.message); }
    assert(thrown, 'pas d\'erreur pour ' + JSON.stringify(c));
  }
});
test('Nombres saisis en texte : "1.5", "1,5", épaisseur invalide -> valeur par défaut', () => {
  const ref = S.computeVwap(barsMarch, { sessionStartMin: 1080, sessionEndMin: 1020, priceSource: 'hlc3', m1: 1.5, m2: 2, m3: 2.5 });
  const out = run(S, barsMarch, { bandMultiplier1: '1.5', bandMultiplier2: 2, bandMultiplier3: '2,5', vwapWidth: 'abc', band1Width: '3' });
  const byTitle = {}; out.plots.forEach(p => { byTitle[p.title] = p; });
  assert(byTitle['VWAP +1.5σ'] && byTitle['VWAP -2.5σ'], 'titres : ' + Object.keys(byTitle));
  const i = barsMarch.length - 1;
  close(ref.up1[i], byTitle['VWAP +1.5σ'].values[i], 0, 'bande +1,5σ');
  close(ref.dn3[i], byTitle['VWAP -2.5σ'].values[i], 0, 'bande -2,5σ');
  assert(byTitle['VWAP'].width === 2 && byTitle['VWAP +1.5σ'].width === 3, 'épaisseurs');
  let thrown = false;
  try { run(S, barsMarch.slice(0, 50), { bandMultiplier1: 'abc' }); } catch (e) { thrown = true; }
  assert(thrown, 'multiplicateur "abc" accepté');
});
test('Liste vide et bougie unique', () => {
  assert(run(S, [], {}).plots.every(p => p.values.length === 0), 'liste vide');
  const one = run(S, [barsMarch[0]], {});
  assert(one.plots.length === 7, 'bougie unique');
});
test('Précision à l\'échelle NQ : West vs deux passes sur 200 000 bougies d\'une même session', () => {
  const big = [];
  let x = 7;
  const rnd = () => ((x = (Math.imul(x, 1664525) + 1013904223) >>> 0) / 4294967296);
  const t0 = ny(2026, 6, 1, 18, 0);
  for (let i = 0; i < 200000; i++) {
    const c = 21000 + Math.round((rnd() - 0.5) * 160) * 0.25;
    big.push({ time: new Date(t0 + i * 250), o: c, h: c, l: c, c, v: 1 + Math.floor(rnd() * 50) }); // bougies de 250 ms, même session
  }
  const res = S.computeVwap(big, { sessionStartMin: 1080, sessionEndMin: 1020, priceSource: 'close', m1: 1, m2: 2, m3: 3 });
  let sw = 0, spw = 0; for (const b of big) { sw += b.v; spw += b.c * b.v; }
  const mean = spw / sw; let ss = 0; for (const b of big) ss += b.v * (b.c - mean) ** 2;
  close(mean, res.vwap[big.length - 1], 1e-8, 'VWAP');
  close(Math.sqrt(ss / sw), res.sigma[big.length - 1], 1e-8, 'σ');
});

section('7. Budget de calcul (Hyperprop : 5000 ms pour un calcul complet)');
test('100 000 bougies 1 min en moins de 250 ms (Node)', () => {
  const many = makeBars(ny(2026, 1, 4, 18, 0), ny(2026, 4, 30, 17, 0), 9);
  const t0 = process.hrtime.bigint();
  run(S, many.slice(0, 100000), {});
  const ms = Number(process.hrtime.bigint() - t0) / 1e6;
  notes.push(`Temps de calcul : ${ms.toFixed(1)} ms pour ${Math.min(100000, many.length)} bougies (Node ; un navigateur peut être 2 à 5 fois plus lent).`);
  assert(many.length >= 100000, 'jeu de données trop court : ' + many.length);
  assert(ms < 250, `trop lent : ${ms.toFixed(1)} ms`);
});

console.log('');
for (const n of notes) console.log('  note: ' + n);
console.log(`\nRÉSULTAT : ${passed} réussis, ${failed} échoués`);
process.exit(failed ? 1 : 0);
