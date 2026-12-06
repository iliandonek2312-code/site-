#!/usr/bin/env node
// =============================================================================
//  Tests hors plateforme du script Hyperprop "ILIAN VOLUME PROFILE PRO".
//  Lancer :  node tests/test_volume_profile.js        (Node 18+, aucune dépendance)
//
//  Le script est chargé tel qu'il sera collé dans Hyperprop et comparé à des
//  calculs de référence écrits séparément : profil construit tick par tick,
//  POC / zone de valeur recalculés, retests des POC nus cherchés bougie par
//  bougie, sessions calculées avec la base de fuseaux IANA (Intl).
//  Des scénarios construits à la main vérifient chaque type d'événement.
//  Contrat Hyperprop documenté (docs.hyperprop.com/indicators) : réglages
//  déclarés par input.* (simulé ici), compute(bars, inputs, hp, chart), bougies
//  { time: Date, o, h, l, c, v? }, horodatage = ouverture de la bougie.
//  Les jeux de test sont écrits avec t (ms UTC) puis convertis en { time: Date }.
// =============================================================================
'use strict';
const fs = require('fs');
const nodePath = require('path');

const SOURCE = fs.readFileSync(nodePath.join(__dirname, '..', 'ilian_volume_profile_pro.js'), 'utf8');
// input.* simulé : renvoie la valeur par défaut et garde la déclaration.
const INPUT_KINDS = ['int', 'float', 'bool', 'color', 'string', 'select', 'source'];
function mockInput(record) {
  const I = {};
  for (const kind of INPUT_KINDS) {
    I[kind] = (label, def, opts) => { record.push({ kind, label, def, opts }); return def; };
  }
  return I;
}
// Bougies au format Hyperprop : { time: Date, o, h, l, c, v }.
function asHyperprop(bars) {
  return bars.map(b => {
    if (b.t === undefined || b.time !== undefined) return b;
    const { t, ...rest } = b;
    return Object.assign({ time: new Date(t) }, rest);
  });
}
function load(src) {
  const decls = [];
  const m = new Function('input', src + '\nreturn { compute, computeWithSettings, currentSettings, analyze, readConfig, ' +
    'evaluateEvents, usEasternOffsetMinutes, detectTickSize, barTimeMs, DEFAULTS };')(mockInput(decls));
  // compute(bars, réglages modifiés, chart) : comme si l'utilisateur avait changé ces réglages dans le panneau.
  return Object.assign({}, m, {
    decls,
    hpCompute: m.compute,
    compute: (bars, overrides, chart) => m.computeWithSettings(asHyperprop(bars),
      Object.assign(m.currentSettings(), overrides || {}), chart && chart.tickSize ? chart : null)
  });
}
const S = load(SOURCE);

let passed = 0, failed = 0;
const notes = [];
function test(name, fn) {
  try { fn(); passed++; console.log('  [OK]    ' + name); }
  catch (e) { failed++; console.log('  [ÉCHEC] ' + name + '\n          ' + String(e.stack || e.message).split('\n').slice(0, 3).join('\n          ')); }
}
function section(t) { console.log('\n== ' + t); }
function assert(c, m) { if (!c) throw new Error(m); }
function eq(exp, act, what) { if (exp !== act) throw new Error(`${what} : attendu ${exp}, obtenu ${act}`); }

// ------------------------------------------------------------- heure de New York (Intl)
const nyFmt = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hourCycle: 'h23',
  year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
function nyParts(utcMs) {
  const p = {};
  for (const x of nyFmt.formatToParts(new Date(utcMs))) p[x.type] = x.value;
  return { y: +p.year, mo: +p.month, d: +p.day, h: +p.hour, mi: +p.minute };
}
function nyOffsetMin(utcMs) {
  const p = nyParts(utcMs);
  return Math.round((Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi) - Math.floor(utcMs / 60000) * 60000) / 60000);
}
const ny = (y, mo, d, h, mi) => {
  let g = Date.UTC(y, mo - 1, d, h, mi) + 300 * 60000;
  for (let k = 0; k < 3; k++) g = Date.UTC(y, mo - 1, d, h, mi) - nyOffsetMin(g) * 60000;
  return g;
};
function refSessionKey(utcMs, startMin, endMin) {
  const p = nyParts(utcMs), mod = p.h * 60 + p.mi;
  const len = ((endMin - startMin) % 1440 + 1440) % 1440 || 1440;
  const into = ((mod - startMin) % 1440 + 1440) % 1440;
  return into < len ? Date.UTC(p.y, p.mo - 1, p.d) / 86400000 - (mod < startMin ? 1 : 0) : null;
}

// ------------------------------------------------------------- profil de référence
function refProfile(bars, tick, rt, distribution = 'uniform') {
  const m = new Map();
  for (const b of bars) {
    if (!(b.v > 0)) continue;
    if (distribution === 'typical') {
      const j = Math.round(((b.h + b.l + b.c) / 3) / tick);
      const r = Math.floor(j / rt);
      m.set(r, (m.get(r) || 0) + b.v);
      continue;
    }
    const jL = Math.round(b.l / tick), jH = Math.round(b.h / tick), nt = jH - jL + 1;
    for (let j = jL; j <= jH; j++) { const r = Math.floor(j / rt); m.set(r, (m.get(r) || 0) + b.v / nt); }
  }
  return m;
}
function refPoc(m) {
  const rows = [...m.keys()].sort((a, b) => a - b);
  const lo = rows[0], hi = rows[rows.length - 1], center = (lo + hi) / 2;
  const max = Math.max(...m.values());
  const cands = rows.filter(r => m.get(r) >= max * (1 - 1e-9));
  cands.sort((a, b) => Math.abs(a - center) - Math.abs(b - center) || a - b);
  return cands[0];
}
function refValueArea(m, poc, pct, method) {
  const rows = [...m.keys()].sort((a, b) => a - b);
  const lo = rows[0], hi = rows[rows.length - 1];
  const vol = r => (r >= lo && r <= hi ? (m.get(r) || 0) : 0);
  const total = [...m.values()].reduce((a, b) => a + b, 0);
  const step = method === 'single' ? 1 : 2;
  let inVa = vol(poc), top = poc, bottom = poc;
  while (inVa < total * pct / 100 * (1 - 1e-12)) {
    const canUp = top < hi, canDn = bottom > lo;
    if (!canUp && !canDn) break;
    let u = 0, d = 0;
    for (let k = 1; k <= step; k++) { u += vol(top + k); d += vol(bottom - k); }
    const tie = Math.abs(u - d) <= 1e-9 * Math.max(u, d);
    const goUp = canUp && (!canDn || tie || u > d), goDn = canDn && (!canUp || tie || d > u);
    if (goUp) { inVa += u; top = Math.min(top + step, hi); }
    if (goDn) { inVa += d; bottom = Math.max(bottom - step, lo); }
  }
  return { vahRow: top, valRow: bottom };
}
const price = (j, tick) => Math.round(j * tick * 1e8) / 1e8;
function refLevels(bars, tick, rt, pct = 70, method = 'pairs', dist = 'uniform') {
  const m = refProfile(bars, tick, rt, dist);
  if (!m.size) return null;
  const poc = refPoc(m), va = refValueArea(m, poc, pct, method);
  return { poc: price(poc * rt + (rt - 1) / 2, tick), vah: price(va.vahRow * rt + rt - 1, tick), val: price(va.valRow * rt, tick) };
}

// ------------------------------------------------------------- données aléatoires réalistes
function makeBars(fromUtc, toUtc, seed, tick, start, stepTicks = 12, periodMin = 1) {
  let x = seed >>> 0;
  const rnd = () => ((x = (Math.imul(x, 1664525) + 1013904223) >>> 0) / 4294967296);
  const bars = [];
  let p = start;
  for (let t = fromUtc; t < toUtc; t += periodMin * 60000) {
    const q = nyParts(t), mod = q.h * 60 + q.mi;
    const dow = new Date(Date.UTC(q.y, q.mo - 1, q.d)).getUTCDay();
    if ((mod >= 1020 && mod < 1080) || dow === 6 || (dow === 5 && mod >= 1020) || (dow === 0 && mod < 1080)) continue;
    if (rnd() < 0.03) continue;
    const o = p;
    let h = o, l = o, c = o;
    for (let k = 0; k < 6; k++) { c = price(Math.round(c / tick) + Math.round((rnd() - 0.5) * stepTicks), tick); h = Math.max(h, c); l = Math.min(l, c); }
    p = c;
    bars.push({ t, o, h, l, c, v: rnd() < 0.01 ? 0 : 1 + Math.floor(-Math.log(1 - rnd()) * 40) });
  }
  return bars;
}
const NQ = makeBars(ny(2026, 3, 1, 18, 0), ny(2026, 3, 13, 17, 0), 11, 0.25, 21000);
const GC = makeBars(ny(2026, 10, 25, 18, 0), ny(2026, 11, 6, 17, 0), 12, 0.1, 2650, 6);
notes.push(`Données aléatoires : NQ ${NQ.length} bougies 1 min (passage à l'heure d'été inclus), GC ${GC.length} bougies 1 min (retour à l'heure d'hiver inclus).`);

function cfgOf(extra) { return S.readConfig(Object.assign({}, extra)); }
function sessionsByRef(bars, startMin, endMin) {
  const out = [];
  let cur = null;
  bars.forEach((b, i) => {
    const k = refSessionKey(b.t, startMin, endMin);
    if (k === null) { cur = null; return; }
    if (!cur || cur.key !== k) { cur = { key: k, idx: [] }; out.push(cur); }
    cur.idx.push(i);
  });
  return out;
}

// =============================================================================
section('1. Profil, POC, VAH, VAL (référence calculée tick par tick)');
for (const [name, bars, tick, extra] of [
  ['NQ, lignes de 4 ticks, méthode par paires', NQ, 0.25, {}],
  ['NQ, lignes de 1 tick, méthode ligne par ligne, 68 %', NQ, 0.25, { rowTicks: 1, vaMethod: 'single', valueAreaPct: 68 }],
  ['NQ, répartition au prix typique', NQ, 0.25, { distribution: 'typical' }],
  ['GC, tick 0,1, lignes de 5 ticks', GC, 0.1, { rowTicks: 5 }]
]) {
  test(`Séances terminées — ${name}`, () => {
    const cfg = cfgOf(Object.assign({ tickSize: tick }, extra));
    const res = S.analyze(bars, cfg);
    const all = sessionsByRef(bars, 1080, 1020);
    const sess = res.partial[0] ? all.slice(1) : all;        // séance incomplète au début : ignorée
    assert(res.sessions.length >= sess.length - 1 && sess.length > 5, 'nombre de séances : ' + res.sessions.length);
    for (let k = 0; k < res.sessions.length; k++) {
      const ref = refLevels(sess[k].idx.map(i => bars[i]), tick, cfg.rowTicks, cfg.valueAreaPct, cfg.vaMethod, cfg.distribution);
      const got = res.sessions[k];
      eq(ref.poc, got.poc, `POC séance ${k}`); eq(ref.vah, got.vah, `VAH séance ${k}`); eq(ref.val, got.val, `VAL séance ${k}`);
    }
  });
}
test('Valeurs évolutives (bougie i incluse) = profil de référence de la séance jusqu\'à i', () => {
  const cfg = cfgOf({ tickSize: 0.25 });
  const res = S.analyze(NQ, cfg);
  const sess = sessionsByRef(NQ, 1080, 1020);
  let checked = 0;
  for (const s of sess) {
    for (let k = 0; k < s.idx.length; k += 37) {
      const i = s.idx[k];
      const ref = refLevels(s.idx.slice(0, k + 1).map(j => NQ[j]), 0.25, 4);
      if (!ref) continue;
      eq(ref.poc, res.devPoc[i], `POC évolutif bougie ${i}`); eq(ref.vah, res.devVah[i], `VAH évolutif bougie ${i}`);
      eq(ref.val, res.devVal[i], `VAL évolutif bougie ${i}`);
      checked++;
    }
  }
  notes.push(`Valeurs évolutives vérifiées sur ${checked} bougies.`);
});
test('Le calcul rapide du POC évolutif donne toujours le résultat de la relecture complète', () => {
  const cfg = cfgOf({ tickSize: 0.25, rowTicks: 1 });
  const res = S.analyze(NQ, cfg);
  const sess = sessionsByRef(NQ, 1080, 1020);
  for (const s of sess.slice(0, 4)) {
    for (let k = 0; k < s.idx.length; k++) {
      const i = s.idx[k];
      const m = refProfile(s.idx.slice(0, k + 1).map(j => NQ[j]), 0.25, 1);
      if (!m.size) continue;
      eq(price(refPoc(m), 0.25), res.devPoc[i], `POC bougie ${i}`);
    }
  }
});
test('Niveaux « précédents » = séance terminée la plus récente, jamais la séance en cours', () => {
  const res = S.analyze(NQ, cfgOf({ tickSize: 0.25 }));
  NQ.forEach((b, i) => {
    let last = null;
    for (const s of res.sessions) if (s.lastBar < i) last = s;
    eq(last ? last.poc : null, res.prevPoc[i], `POC précédent bougie ${i}`);
    eq(last ? last.vah : null, res.prevVah[i], `VAH précédent bougie ${i}`);
  });
});
test('Séances RTH 09:30-16:00 et fenêtre libre GC 08:20-13:30', () => {
  for (const [extra, win, bars, tick] of [[{ session: 'rth' }, [570, 960], NQ, 0.25],
    [{ session: 'custom', customStart: '08:20', customEnd: '13:30' }, [500, 810], GC, 0.1]]) {
    const cfg = cfgOf(Object.assign({ tickSize: tick }, extra));
    const res = S.analyze(bars, cfg);
    const sess = sessionsByRef(bars, win[0], win[1]);
    const firstFull = sess.findIndex(s => nyParts(bars[s.idx[0]].t).h * 60 + nyParts(bars[s.idx[0]].t).mi === win[0]);
    const full = sess.slice(firstFull);
    eq(full.length, res.sessions.length + (res.sessions.length < full.length ? 1 : 0), 'nombre de séances');
    res.sessions.forEach((got, k) => {
      const ref = refLevels(full[k].idx.map(i => bars[i]), tick, 4);
      eq(ref.poc, got.poc, 'POC'); eq(ref.vah, got.vah, 'VAH'); eq(ref.val, got.val, 'VAL');
    });
  }
});
test('Séances CME : début à 18:00 heure de New York, été comme hiver', () => {
  for (const [bars, tick] of [[NQ, 0.25], [GC, 0.1]]) {
    const res = S.analyze(bars, cfgOf({ tickSize: tick }));
    bars.forEach((b, i) => {
      if (res.sessionStart[i] && i > 0) {
        const p = nyParts(b.t);
        assert(p.h === 18 && p.mi <= 5, `début de séance à ${p.h}:${p.mi} (${new Date(b.t).toISOString()})`);
      }
    });
  }
});

// =============================================================================
section('2. HVN / LVN (profil à deux bosses construit à la main)');
const DAY = (d, h, mi) => ny(2026, 1, d, h, mi);
const VP_CFG = { session: 'custom', customStart: '10:00', customEnd: '11:00', tickSize: 0.25, rowTicks: 1 };
function q(p) { return Math.round(p * 4) / 4; }
// Séance de 60 bougies d'1 point de range ; volume = fonction du prix médian.
function sessionBars(day, mids, volOf) {
  return mids.map((m, k) => ({ t: DAY(day, 10, k), o: q(m), h: q(m) + 0.5, l: q(m) - 0.5, c: q(m), v: Math.max(1, Math.round(volOf(m))) }));
}
function zigzag(lo, hi, step, count) {
  const out = []; let p = lo, d = step;
  while (out.length < count) { out.push(p); if (p + d > hi || p + d < lo) d = -d; p += d; }
  return out;
}
function fillers(day, mid, count = 30, v = 50) {
  const out = [];
  for (let k = 0; k < count; k++) out.push({ t: DAY(day, 9, 30 + k), o: mid, h: mid + 0.5, l: mid - 0.5, c: mid, v });
  return out;
}
// Prolonge une série de bougies d'1 point de range : clôtures successives données.
function path(day, startMin, fromClose, closes, v = 50) {
  const out = []; let o = fromClose;
  closes.forEach((c, k) => {
    out.push({ t: DAY(day, 10, startMin + k), o, h: Math.max(o, c) + 0.25, l: Math.min(o, c) - 0.25, c, v });
    o = c;
  });
  return out;
}
const bimodal = m => 100 * Math.exp(-((m - 101) ** 2) / 2) + 60 * Math.exp(-((m - 109) ** 2) / 2);
const BIMODAL_DAY = sessionBars(5, zigzag(99, 111, 0.5, 60), bimodal);   // 99 -> 111 -> 99 -> 105

test('Deux bosses (101 et 109) séparées par un creux (105) : POC, HVN et LVN', () => {
  const bars = BIMODAL_DAY.concat(fillers(6, 112));
  const res = S.analyze(bars, cfgOf(VP_CFG));
  const s = res.sessions[0];
  assert(Math.abs(s.poc - 101) <= 1, 'POC ' + s.poc);
  assert(s.hvn.length >= 1 && Math.abs(s.hvn[0].price - 109) <= 1, 'HVN ' + JSON.stringify(s.hvn));
  assert(s.lvn.length >= 1 && Math.abs(s.lvn[0].price - 105) <= 1.5, 'LVN ' + JSON.stringify(s.lvn));
  assert(s.lvn[0].lo <= s.lvn[0].price && s.lvn[0].hi >= s.lvn[0].price && s.lvn[0].lo > 101 && s.lvn[0].hi < 109,
    'zone de faible acceptation ' + JSON.stringify(s.lvn[0]));
  notes.push(`Profil à deux bosses : POC ${s.poc}, HVN ${s.hvn[0].price}, LVN ${s.lvn[0].price} (zone ${s.lvn[0].lo} – ${s.lvn[0].hi}).`);
});
test('Une seule bosse : aucun LVN, aucun HVN hors POC', () => {
  const day = sessionBars(5, zigzag(100, 110, 0.5, 60), m => 100 * Math.exp(-((m - 105) ** 2) / 8) + 1);
  const res = S.analyze(day.concat(fillers(6, 112)), cfgOf(VP_CFG));
  eq(0, res.sessions[0].lvn.length, 'LVN'); eq(0, res.sessions[0].hvn.length, 'HVN');
});

// =============================================================================
section('3. Événements (scénarios construits à la main, ATR = 1 point)');
const HUMP_DAY = sessionBars(5, zigzag(100, 110, 0.5, 56), m => 100 * Math.exp(-((m - 105) ** 2) / 8) + 1)
  .concat(path(5, 56, 100, [102, 106, 111, 116], 1));          // fin de séance rapide vers 116, volume minime
const HUMP = S.analyze(HUMP_DAY.concat(fillers(6, 116)), cfgOf(VP_CFG)).sessions[0];
const V = HUMP.vah, L = HUMP.val, P = HUMP.poc;
notes.push(`Séance de référence des scénarios : VAL ${L}, POC ${P}, VAH ${V}.`);
function stepsDown(from, to) { const out = []; for (let c = from - 0.5; c > to + 1e-9; c -= 0.5) out.push(q(c)); return out; }
function stepsUp(from, to) { const out = []; for (let c = from + 0.5; c < to - 1e-9; c += 0.5) out.push(q(c)); return out; }
function eventsOf(bars, extra) {
  const res = S.analyze(bars, cfgOf(Object.assign({ mode: 'score' }, VP_CFG, extra)));
  return { res, ev: res.events.filter(e => !e.provisional) };
}

test('Rejet de la valeur au-dessus du VAH (acheteur)', () => {
  const pre = HUMP_DAY.concat(fillers(6, 116));
  const down = stepsDown(116, V + 1);
  const approach = path(6, 0, 116, down.concat([V + 1]));
  const touchIdx = pre.length + approach.length;
  const touch = { t: DAY(6, 10, approach.length), o: V + 1, h: V + 1.25, l: V - 0.25, c: V + 0.75, v: 120 };
  const after = path(6, approach.length + 1, V + 0.75, [V + 1.25, V + 1.75]);
  const { ev } = eventsOf(pre.concat(approach, [touch], after));
  const e = ev.find(x => x.kind === 'reaction' && x.type === 'vah');
  assert(e, 'aucun événement VAH : ' + JSON.stringify(ev.map(x => x.label)));
  eq(touchIdx, e.bar, 'bougie de l\'événement'); eq(1, e.dir, 'sens');
  assert(e.label.startsWith('Rejet de la valeur au-dessus du VAH'), e.label);
  assert(e.score >= 0 && e.score <= 100 && Number.isInteger(e.score), 'score ' + e.score);
  assert(!ev.some(x => x.kind === 'reentry'), 'réintégration inattendue');
  notes.push(`Rejet au-dessus du VAH : score ${e.score}/100 ${JSON.stringify(e.components)}.`);
});
test('Réintégration de la valeur par le haut (ouverture au-dessus du VAH, 3 clôtures dans la valeur)', () => {
  const pre = HUMP_DAY.concat(fillers(6, 116));
  const closes = stepsDown(116, V + 0.5).concat([V - 0.5, V - 1, V - 1.5, V - 2, V - 2.5]);
  const bars = pre.concat(path(6, 0, 116, closes));
  const { ev } = eventsOf(bars);
  const re = ev.filter(x => x.kind === 'reentry');
  eq(1, re.length, 'nombre de réintégrations');
  const thirdInside = pre.length + closes.indexOf(V - 1.5);
  eq(thirdInside, re[0].bar, 'bougie de la réintégration'); eq(-1, re[0].dir, 'sens');
  eq(L, re[0].target, 'cible'); eq(1, re[0].components.openOutside, 'ouverture hors valeur');
  assert(!ev.some(x => x.kind === 'reaction' && x.type === 'vah'), 'le VAH cassé ne doit pas produire de réaction');
});
test('Pas de réintégration si le prix n\'est resté hors de la valeur que 2 bougies (ouverture dans la valeur)', () => {
  const pre = HUMP_DAY.concat(fillers(6, V - 1.5));
  const closes = [V - 1, V - 0.5, V + 0.75, V + 1, V - 0.75, V - 1.25, V - 1.75, V - 2.25];
  const { ev } = eventsOf(pre.concat(path(6, 0, V - 1.5, closes)));
  eq(0, ev.filter(x => x.kind === 'reentry').length, 'réintégrations');
});
test('Échec de sortie au-dessus du VAH (vendeur)', () => {
  const pre = HUMP_DAY.concat(fillers(6, 106.5));
  const up = stepsUp(106.5, V - 1).concat([V - 1]);
  const approach = path(6, 0, 106.5, up);
  const probeIdx = pre.length + approach.length;
  const probe = { t: DAY(6, 10, approach.length), o: V - 1, h: V + 1, l: V - 1.25, c: V - 0.75, v: 50 };
  const after = path(6, approach.length + 1, V - 0.75, [V - 1.25, V - 1.75]);
  const { ev } = eventsOf(pre.concat(approach, [probe], after));
  const e = ev.find(x => x.kind === 'reaction' && x.type === 'vah');
  assert(e, 'aucun événement : ' + JSON.stringify(ev.map(x => x.label)));
  eq(probeIdx, e.bar, 'bougie'); eq(-1, e.dir, 'sens');
  assert(e.label.startsWith('Échec de sortie au-dessus du VAH'), e.label);
  assert(e.components.rejection > 0.5, 'mèche haute attendue : ' + e.components.rejection);
});
test('Niveau cassé : aucune réaction', () => {
  const pre = HUMP_DAY.concat(fillers(6, 116));
  const closes = stepsDown(116, V + 1).concat([V + 1, V - 0.75, V - 1.25, V - 0.75, V - 1.5]);
  const { ev } = eventsOf(pre.concat(path(6, 0, 116, closes)));
  eq(0, ev.filter(x => x.kind === 'reaction' && x.type === 'vah').length, 'réactions sur le VAH');
});
test('Réaction confirmée en 2e bougie, plus tard que confirmBars : aucune', () => {
  const pre = HUMP_DAY.concat(fillers(6, 116));
  const approach = path(6, 0, 116, stepsDown(116, V + 1).concat([V + 1]));
  const touch = { t: DAY(6, 10, approach.length), o: V + 1, h: V + 1.25, l: V - 0.25, c: V + 0.25, v: 50 };
  const late = path(6, approach.length + 1, V + 0.25, [V + 0.25, V + 0.25, V + 1.5]);   // confirmation à la 4e bougie
  const { ev } = eventsOf(pre.concat(approach, [touch], late));
  eq(0, ev.filter(x => x.kind === 'reaction' && x.type === 'vah').length, 'réactions');
  const on2 = path(6, approach.length + 1, V + 0.25, [V + 1, V + 1.5]);                // confirmation à la 2e bougie
  const r2 = eventsOf(pre.concat(approach, [touch], on2)).ev.filter(x => x.kind === 'reaction' && x.type === 'vah');
  eq(1, r2.length, 'réaction confirmée en 2e bougie');
  assert(r2[0].components.speed < 1 && r2[0].components.speed > 0.3, 'note de rapidité ' + r2[0].components.speed);
});
test('POC nu : tracé jusqu\'au retest, réaction, puis retiré', () => {
  const day2 = sessionBars(6, zigzag(120, 130, 0.5, 60), m => 100 * Math.exp(-((m - 125) ** 2) / 8) + 1);
  const pre = HUMP_DAY.concat(fillers(6, 125), day2, fillers(7, 108));
  const approach = path(7, 0, 108, stepsDown(108, P + 1).concat([P + 1]));
  const touchIdx = pre.length + approach.length;
  const touch = { t: DAY(7, 10, approach.length), o: P + 1, h: P + 1.25, l: P - 0.25, c: P + 0.75, v: 150 };
  const after = path(7, approach.length + 1, P + 0.75, [P + 1.25, P + 1.75, P + 2.25]);
  const bars = pre.concat(approach, [touch], after);
  const { ev } = eventsOf(bars);
  const e = ev.find(x => x.type === 'npoc');
  assert(e, 'aucune réaction sur POC nu : ' + JSON.stringify(ev.map(x => x.label)));
  eq(touchIdx, e.bar, 'bougie'); eq(1, e.dir, 'sens'); eq(P, e.price, 'prix');
  assert(e.label.includes('POC nu') && e.label.includes('(05/01)'), e.label);
  eq(1, e.components.level, 'note niveau du POC nu');
  const lv = S.analyze(bars, cfgOf(Object.assign({ mode: 'levels' }, VP_CFG)));
  const entry = lv.nakedAll.find(x => x.price === P);
  eq(touchIdx, entry.testedBar, 'bougie du retest');
  const col = lv.naked.findIndex(arr => arr[touchIdx] === P);
  assert(col >= 0, 'POC nu non tracé à la bougie du retest');
  const startDraw = lv.naked[col].findIndex(v => v === P);
  const end2 = pre.length - 30;                               // 1re bougie après la séance 2
  eq(end2 + 1, startDraw, 'début du tracé (bougie après la fin de la séance 2, sans trait vertical)');
  assert(lv.naked[col].slice(startDraw, touchIdx + 1).every(v => v === P), 'tracé interrompu');
  assert(lv.naked[col].slice(touchIdx + 1).every(v => v !== P), 'tracé après le retest');
});
test('Zone de faible acceptation : un seul événement à l\'entrée', () => {
  const pre = BIMODAL_DAY.concat(fillers(6, 112));
  const res0 = S.analyze(pre, cfgOf(VP_CFG));
  const z = res0.sessions[0].lvn[0];
  const closes = stepsDown(112, z.hi + 0.5).concat([q((z.lo + z.hi) / 2), q((z.lo + z.hi) / 2) - 0.25, q((z.lo + z.hi) / 2), z.lo - 1, z.lo - 1.5]);
  const { res, ev } = eventsOf(pre.concat(path(6, 0, 112, closes)));
  const la = ev.filter(x => x.kind === 'lowAcceptance');
  eq(1, la.length, 'nombre d\'entrées');
  eq(pre.length + closes.indexOf(q((z.lo + z.hi) / 2)), la[0].bar, 'bougie d\'entrée');
  eq(-1, la[0].dir, 'sens de traversée');
  assert(res.inLowAccept[la[0].bar] && !res.inLowAccept[la[0].bar - 1], 'indicateur de zone');
});
test('Délai entre deux événements sur le même niveau (cooldownBars)', () => {
  const pre = HUMP_DAY.concat(fillers(6, 116));
  const approach = path(6, 0, 116, stepsDown(116, V + 1).concat([V + 1]));
  const touch = (k, o) => ({ t: DAY(6, 10, k), o, h: o + 0.25, l: V - 0.25, c: V + 0.75, v: 50 });
  let bars = pre.concat(approach), k = approach.length;
  for (let rep = 0; rep < 3; rep++) {
    bars.push(touch(k++, V + 1));
    bars = bars.concat(path(6, k, V + 0.75, [V + 1.25, V + 1.25]).map(b => b)); k += 2;
    bars.push(Object.assign({}, path(6, k++, V + 1.25, [V + 1])[0]));
  }
  bars = bars.concat(path(6, k, V + 1, [V + 1.5, V + 2]));
  const n1 = eventsOf(bars).ev.filter(x => x.type === 'vah').length;
  const n0 = eventsOf(bars, { cooldownBars: 0 }).ev.filter(x => x.type === 'vah').length;
  eq(1, n1, 'avec délai de 15 bougies'); eq(3, n0, 'sans délai');
});

// =============================================================================
section('4. Absence de repaint et de fuite du futur');
const SUB = NQ.slice(0, 6000);
test('Niveaux : calcul sur bougies tronquées à k = calcul complet à k (toutes les lignes, bit à bit)', () => {
  const full = S.compute(SUB, { tickSize: 0.25 }, {});
  for (const k of [1, 2, 50, 1379, 1380, 1381, 2765, 3000, 4500, 5999]) {
    const part = S.compute(SUB.slice(0, k), { tickSize: 0.25 }, {});
    eq(full.plots.length, part.plots.length, 'nombre de tracés');
    for (let p = 0; p < full.plots.length; p++) {
      if (full.plots[p].values.every(v => v === null)) continue;      // ligne de texte
      for (let i = Math.max(0, k - 400); i < k; i++) {
        if (full.plots[p].values[i] !== part.plots[p].values[i]) {
          throw new Error(`tracé "${full.plots[p].title}" bougie ${i} (k=${k}) : ${full.plots[p].values[i]} / ${part.plots[p].values[i]}`);
        }
      }
    }
  }
});
test('Score : événements des bougies closes identiques sur données tronquées ; bougie en cours non validée', () => {
  const full = S.compute(SUB, { mode: 'score', tickSize: 0.25 }, {});
  for (const k of [100, 1500, 2900, 4321, 5999]) {
    const part = S.compute(SUB.slice(0, k), { mode: 'score', tickSize: 0.25 }, {});
    for (let p = 0; p < 3; p++) {
      for (let i = 0; i < k - 1; i++) {
        if (full.plots[p].values[i] !== part.plots[p].values[i]) throw new Error(`tracé ${p} bougie ${i} (k=${k})`);
      }
      if (p < 2) eq(null, part.plots[p].values[k - 1], 'bougie en cours');
    }
  }
});
test('Bougie en cours modifiée : aucune bougie close ne change', () => {
  for (const mode of ['levels', 'score']) {
    const a = S.compute(SUB, { mode, tickSize: 0.25 }, {});
    const live = SUB.slice();
    const last = Object.assign({}, live[live.length - 1]);
    last.h += 20; last.l -= 20; last.c += 5; last.v += 5000;
    live[live.length - 1] = last;
    const b = S.compute(live, { mode, tickSize: 0.25 }, {});
    for (let p = 0; p < a.plots.length; p++) {
      for (let i = 0; i < live.length - 1; i++) {
        if (a.plots[p].values[i] !== b.plots[p].values[i]) throw new Error(`${mode} tracé ${p} bougie ${i}`);
      }
    }
  }
});
test('Les événements ne regardent pas le futur : taux de réussite ≈ entrées au hasard sur une marche aléatoire', () => {
  const bars = makeBars(ny(2026, 1, 4, 18, 0), ny(2026, 4, 3, 17, 0), 99, 0.25, 21000);
  const cfg = cfgOf({ mode: 'score', tickSize: 0.25 });
  const res = S.analyze(bars, cfg);
  const done = res.events.filter(e => e.outcome === 'win' || e.outcome === 'loss' || e.outcome === 'none');
  const rate = done.filter(e => e.outcome === 'win').length / done.length;
  // Référence : entrées toutes les 7 bougies, sens alterné, même ATR, même évaluation.
  const fake = { n: bars.length, events: [] };
  let trs = [], pc = null;
  bars.forEach((b, i) => {
    const atr = trs.length >= 20 ? trs.slice(-20).reduce((x, y) => x + y, 0) / 20 : null;
    if (atr && i % 7 === 0) fake.events.push({ bar: i, dir: i % 14 === 0 ? 1 : -1, score: 50, atr, provisional: false });
    trs.push(pc === null ? b.h - b.l : Math.max(b.h - b.l, Math.abs(b.h - pc), Math.abs(b.l - pc))); pc = b.c;
  });
  S.evaluateEvents(fake, bars, cfg);
  const fd = fake.events.filter(e => e.outcome !== 'open');
  const base = fd.filter(e => e.outcome === 'win').length / fd.length;
  const se = Math.sqrt(base * (1 - base) / done.length);
  notes.push(`Marche aléatoire (${bars.length} bougies) : ${done.length} événements, ${(100 * rate).toFixed(1)} % gagnants ; entrées au hasard ${(100 * base).toFixed(1)} % (écart-type ${(100 * se).toFixed(1)} pt).`);
  assert(Math.abs(rate - base) < 4 * se, `écart suspect : ${(100 * rate).toFixed(1)} % contre ${(100 * base).toFixed(1)} %`);
});

// =============================================================================
section('5. Sorties et affichage');
test('Mode niveaux : format { plots: [{ title, values, color, width }] }, 21 tracés par défaut', () => {
  const out = S.compute(SUB, { tickSize: 0.25 }, {});
  eq('plots', Object.keys(out).join(), 'clés');
  eq(21, out.plots.length, 'nombre de tracés');
  for (const p of out.plots) {
    eq('title,values,color,width', Object.keys(p).join(), 'clés de tracé');
    eq(SUB.length, p.values.length, 'longueur');
    assert(p.values.every(v => v === null || Number.isFinite(v)), 'valeur non numérique dans ' + p.title);
    assert(typeof p.title === 'string' && p.title.length > 0, 'titre');
  }
  const info = out.plots[out.plots.length - 1].title;
  assert(/^POC nus : /.test(info) && /Dernier événement/.test(info), info);
  notes.push('Légende (mode niveaux) : ' + info);
});
test('Mode score : plots + range -100..100 + guides ±seuil', () => {
  const out = S.compute(SUB, { mode: 'score', tickSize: 0.25 }, {});
  eq('plots,range,guides', Object.keys(out).join(), 'clés');
  eq(-100, out.range.min, 'range'); eq(70, out.guides[0], 'guide'); eq(-70, out.guides[1], 'guide');
  const [bull, bear] = out.plots;
  assert(bull.values.every(v => v === null || (v >= 0 && v <= 100)), 'acheteur hors 0..100');
  assert(bear.values.every(v => v === null || (v <= 0 && v >= -100)), 'vendeur hors -100..0');
  notes.push('Légende (mode score) : ' + out.plots[3].title);
  notes.push('Légende (mode score) : ' + out.plots[4].title);
});
test('Lignes masquables individuellement ; nombres d\'HVN/LVN/POC nus réglables', () => {
  const out = S.compute(SUB, { tickSize: 0.25, showDevVa: false, showLvn: 'false', hvnCount: 1, nakedSlots: 2, showInfo: false }, {});
  const t = out.plots.map(p => p.title.replace(/ [\d.]+ \(.*\)$/, ''));
  eq('POC séance,POC précédent,VAH précédent,VAL précédent,HVN 1,POC nu 1,POC nu 2', t.join(), 'tracés');
});
test('Pas de trait vertical : 1re bougie de séance et changement de niveaux non tracés', () => {
  const out = S.compute(SUB, { tickSize: 0.25 }, {});
  const res = S.analyze(SUB, cfgOf({ tickSize: 0.25 }));
  SUB.forEach((b, i) => {
    if (res.sessionStart[i]) eq(null, out.plots[0].values[i], 'POC séance à la 1re bougie');
    if (res.levelsChanged[i]) eq(null, out.plots[3].values[i], 'POC précédent au changement');
  });
  assert(res.levelsChanged.some(x => x), 'aucun changement de séance dans les données');
});
test('Séance incomplète au début des données : ni tracée, ni utilisée comme séance précédente', () => {
  const cut = SUB.slice(300);
  const res = S.analyze(cut, cfgOf({ tickSize: 0.25 }));
  assert(res.partial[0], 'séance incomplète non détectée');
  const out = S.compute(cut, { tickSize: 0.25 }, {});
  const firstNew = res.sessionStart.findIndex((x, i) => x && i > 0);
  assert(out.plots[0].values.slice(0, firstNew).every(v => v === null), 'séance incomplète tracée');
  assert(out.plots[3].values.slice(0, firstNew + 1).every(v => v === null), 'séance incomplète utilisée comme précédente');
});
test('maxBars : seules les N dernières bougies sont analysées, le reste vaut null', () => {
  const out = S.compute(SUB, { tickSize: 0.25, maxBars: 2000 }, {});
  const direct = S.compute(SUB.slice(SUB.length - 2000), { tickSize: 0.25 }, {});
  for (let p = 0; p < out.plots.length; p++) {
    eq(SUB.length, out.plots[p].values.length, 'longueur');
    assert(out.plots[p].values.slice(0, SUB.length - 2000).every(v => v === null), 'valeurs avant la fenêtre');
    assert(out.plots[p].values.slice(SUB.length - 2000).every((v, i) => v === direct.plots[p].values[i]), 'fenêtre');
  }
});

// =============================================================================
section('6. Données et réglages');
test('Taille du tick détectée : 0,25 (NQ) et 0,1 (GC)', () => {
  eq(0.25, S.detectTickSize(NQ), 'NQ'); eq(0.1, S.detectTickSize(GC), 'GC');
  eq(0.25, S.analyze(NQ.slice(0, 3000), cfgOf({})).tick, 'NQ via tickSize auto');
});
test('Heure en Date, en millisecondes, en secondes, ou à la clôture : mêmes résultats', () => {
  const a = S.compute(SUB, { tickSize: 0.25 }, {});
  const sec = S.compute(SUB.map(({ t, ...r }) => Object.assign({ time: t / 1000 }, r)), { tickSize: 0.25 }, {});
  const ms = S.compute(SUB.map(({ t, ...r }) => Object.assign({ time: t }, r)), { tickSize: 0.25 }, {});
  const old = S.compute(SUB, { tickSize: 0.25 }, {});   // ancien champ t, lu tel quel
  for (let p = 0; p < a.plots.length; p++) {
    assert(a.plots[p].values.every((v, i) => v === ms.plots[p].values[i]), 'millisecondes, tracé ' + p);
    assert(a.plots[p].values.every((v, i) => v === old.plots[p].values[i]), 'champ t, tracé ' + p);
  }
  const S2 = load(SOURCE.replace('var TIME_IS_BAR_OPEN = true;', 'var TIME_IS_BAR_OPEN = false;'));
  const clo = S2.compute(SUB.map(b => Object.assign({}, b, { t: b.t + 60000 })), { tickSize: 0.25 }, {});
  for (let p = 0; p < a.plots.length; p++) {
    assert(a.plots[p].values.every((v, i) => v === sec.plots[p].values[i]), 'secondes, tracé ' + p);
    assert(a.plots[p].values.every((v, i) => v === clo.plots[p].values[i]), 'clôture, tracé ' + p);
  }
});
test('Décalage horaire de New York = base IANA, chaque heure de 2024 à 2030', () => {
  for (let t = Date.UTC(2024, 0, 1); t < Date.UTC(2031, 0, 1); t += 3600000) {
    if (S.usEasternOffsetMinutes(t) !== nyOffsetMin(t)) throw new Error(new Date(t).toISOString());
  }
});
test('Champ manquant ou réglage invalide : erreur explicite', () => {
  let msg = '';
  try { S.compute(SUB.slice(0, 10).map(b => ({ t: b.t, o: b.o, high: b.h, l: b.l, c: b.c, v: b.v })), {}, {}); } catch (e) { msg = e.message; }
  assert(/champ "h"/.test(msg), msg);
  msg = '';
  try { S.compute(SUB.slice(0, 10).map(b => ({ o: b.o, h: b.h, l: b.l, c: b.c, v: b.v })), {}, {}); } catch (e) { msg = e.message; }
  assert(/champ "time"/.test(msg), 'heure absente : ' + msg);
  msg = '';
  try { S.compute(SUB.slice(0, 10).map(b => ({ t: b.t, o: b.o, h: b.h, l: b.l, c: b.c })), {}, {}); } catch (e) { msg = e.message; }
  assert(/volume \(champ v\)/.test(msg), 'volume absent : ' + msg);
  const bad = [{ mode: 'x' }, { tickSize: -1 }, { rowTicks: 0 }, { rowTicks: 2.5 }, { valueAreaPct: 0 }, { vaMethod: 'x' },
    { distribution: 'x' }, { volRatioMax: 1 }, { confirmBars: 0 }, { session: 'custom', customStart: '9h30' }, { hvnCount: 11 }];
  for (const c of bad) {
    let ok = false;
    try { S.compute(SUB.slice(0, 50), c, {}); } catch (e) { ok = /^ILIAN VP : /.test(e.message); }
    assert(ok, 'pas d\'erreur pour ' + JSON.stringify(c));
  }
});
test('Nombres saisis en texte ("70", "0,6") et booléens "true"/"false"', () => {
  const a = S.compute(SUB, { mode: 'score', tickSize: '0.25', valueAreaPct: '70', reactAtr: '0,6', showInfo: 'false' }, {});
  const b = S.compute(SUB, { mode: 'score', tickSize: 0.25, valueAreaPct: 70, reactAtr: 0.6, showInfo: false }, {});
  eq(3, a.plots.length, 'tracés');
  for (let p = 0; p < 3; p++) assert(a.plots[p].values.every((v, i) => v === b.plots[p].values[i]), 'tracé ' + p);
});
test('Liste vide, bougie unique, volumes nuls', () => {
  for (const mode of ['levels', 'score']) {
    assert(S.compute([], { mode, tickSize: 0.25 }, {}).plots.every(p => p.values.length === 0), 'liste vide');
    assert(S.compute([SUB[0]], { mode, tickSize: 0.25 }, {}).plots.length > 0, 'bougie unique');
    S.compute(SUB.slice(0, 500).map(b => Object.assign({}, b, { v: 0 })), { mode, tickSize: 0.25 }, {});
  }
});

section('7. Contrat Hyperprop (input.*, compute, chart)');
test('64 réglages déclarés par input.*, libellés et clés uniques, bornes cohérentes', () => {
  eq(64, S.decls.length, 'déclarations');
  eq(64, new Set(S.decls.map(d => d.label)).size, 'libellés uniques');
  const settings = S.currentSettings();
  eq(Object.keys(S.DEFAULTS).sort().join(','), Object.keys(settings).sort().join(','), 'réglages = DEFAULTS');
  for (const d of S.decls) {
    if (d.kind === 'int' || d.kind === 'float') {
      assert(d.opts && S.DEFAULTS[d.opts.key] === d.def, 'clé ' + d.label);
      assert(d.opts.min <= d.def && d.def <= d.opts.max, 'défaut hors bornes : ' + d.label);
      if (d.kind === 'int') assert(Number.isInteger(d.def), 'entier : ' + d.label);
    }
    if (d.kind === 'select') {
      const values = d.opts.map(c => typeof c === 'string' ? c : c.value);
      assert(values.includes(d.def), 'défaut absent des choix : ' + d.label);
    }
  }
  S.readConfig(settings);   // les valeurs par défaut sont valides
});
test('compute(bars, inputs, hp, chart) : signature, tick du graphique, API interdites absentes', () => {
  assert(/function compute\(bars, inputs, hp, chart\)/.test(SOURCE), 'signature');
  const code = SOURCE.replace(/\/\/.*$/gm, '').replace(/'(?:[^'\\\n]|\\.)*'/g, "''");
  for (const w of ['window', 'document', 'localStorage', 'sessionStorage', 'fetch', 'XMLHttpRequest', 'WebSocket',
    'eval', 'setTimeout', 'setInterval', 'import', 'require', 'Function', 'async', 'await']) {
    assert(!new RegExp('\\b' + w + '\\b').test(code), 'API interdite dans le script : ' + w);
  }
  const bars = asHyperprop(SUB);
  const viaChart = S.hpCompute(bars, {}, { chart: { tickSize: 0.25 } }, { tickSize: 0.25, symbol: 'NQZ6', timeframe: '1m' });
  const fixed = S.compute(SUB, { tickSize: 0.25 }, {});
  eq(fixed.plots.length, viaChart.plots.length, 'tracés');
  for (let p = 0; p < fixed.plots.length; p++) {
    assert(fixed.plots[p].values.every((v, i) => v === viaChart.plots[p].values[i]), 'tick du graphique, tracé ' + p);
  }
  const noChart = S.hpCompute(bars, {}, {});   // tick déduit des prix
  eq(fixed.plots.length, noChart.plots.length, 'sans chart');
});

section('8. Budget de calcul (Hyperprop : 5 000 ms pour un calcul complet)');
test('100 000 bougies 1 min : premier calcul < 500 ms par mode (Node)', () => {
  const many = asHyperprop(makeBars(ny(2026, 1, 4, 18, 0), ny(2026, 5, 1, 17, 0), 5, 0.25, 21000).slice(0, 100000));
  assert(many.length === 100000, 'jeu trop court : ' + many.length);
  const S3 = load(SOURCE);   // code « froid » : pas encore optimisé par le moteur JavaScript
  const times = [];
  for (const mode of ['levels', 'score']) {
    const t0 = process.hrtime.bigint();
    S3.compute(many, { mode }, {});
    times.push([mode, Number(process.hrtime.bigint() - t0) / 1e6]);
  }
  notes.push('Temps de calcul, 100 000 bougies : ' + times.map(([m, t]) => `${m} ${t.toFixed(0)} ms`).join(', ') +
    ' (Node ; un navigateur peut être 2 à 3 fois plus lent).');
  for (const [m, t] of times) assert(t < 500, `${m} : ${t.toFixed(0)} ms`);
});

console.log('');
for (const n of notes) console.log('  note: ' + n);
console.log(`\nRÉSULTAT : ${passed} réussis, ${failed} échoués`);
process.exit(failed ? 1 : 0);
