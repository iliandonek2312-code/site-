// =============================================================================
//  ILIAN MARKET MAP PRO  —  Hyperprop Script  —  v1.0.0
//  Futures NQ / MNQ et GC / MGC, 1 min et 5 min.
//
//  La « carte » du marché de la séance, à poser sur le graphique des prix :
//    1. VWAP de session (rose) et son étiquette de prix
//    2. Profil de volume de la séance, dessiné en barres horizontales à partir de
//       la première bougie de la séance : lignes grises, Value Area en rose
//    3. POC en pointillés avec son étiquette ; VAH / VAL en option
//    4. Zones SUPPLY (offre) et DEMAND (demande) construites sur des PIVOTS
//       pondérés par le volume : un pivot ne devient une zone que si le volume de
//       sa fenêtre dépasse la moyenne, et l'épaisseur de la zone suit le prix
//       moyen des corps de bougie pondéré par le volume
//
//  Complément de ILIAN VWAP MEAN REVERSION PRO (signaux BUY / SELL) : ce script-ci
//  n'émet aucun signal et ne passe aucun ordre.
//
//  GARANTIES
//    - Les zones n'utilisent que des bougies CLOSES : un pivot n'est connu qu'après
//      pivotRight bougies, la zone est dessinée à partir de la bougie suivante (jamais
//      rétroactivement) et elle ne change plus ensuite, sauf pour se terminer.
//    - Le profil et la VWAP de la séance en cours sont « en développement » : ils
//      incluent la bougie en cours, comme la VWAP intégrée de n'importe quel terminal.
//    - Le delta et l'order flow sont indisponibles dans Hyperprop : jamais simulés.
//
//  CONTRAT : docs.hyperprop.com/indicators — réglages input.*, compute(bars,
//  inputs, hp, chart), bougies { time: Date, o, h, l, c, v }.
//  INSTALLATION : Indicators -> My scripts -> Create script -> coller -> Overlay
//  -> Save & add to chart.
// =============================================================================

// =============================================================================
//  RÉGLAGES — le panneau de réglages Hyperprop est généré par ces déclarations.
// =============================================================================

// ---- Session --------------------------------------------------------------------
const SESSION = input.select('Session · Type', 'rth', [
  { value: 'rth', label: 'RTH : 09:30 -> 16:00 New York (profil lisible en intraday)' },
  { value: 'globex', label: 'CME Globex : 18:00 -> 17:00 New York' },
  { value: 'custom', label: 'Fenêtre libre (heures ci-dessous)' },
]);
const CUSTOM_START = input.string('Session · Début de la fenêtre libre (HH:MM New York)', '08:20');
const CUSTOM_END = input.string('Session · Fin de la fenêtre libre (HH:MM New York)', '13:30');
const HIDE_PARTIAL = input.bool('Session · Masquer la session incomplète du début', true);
const HIDE_CONNECTOR = input.bool('Session · Couper la VWAP entre deux sessions', true);
const LAST_BAR = input.select('Session · Dernière bougie', 'open', [
  { value: 'open', label: 'Toujours en cours : elle ne crée ni ne casse aucune zone (recommandé)' },
  { value: 'clock', label: 'Close dès que son heure de fin est passée' },
]);
const MANUAL_TICK = input.float('Session · Taille du tick (si le graphique ne la donne pas)', 0.25, { key: 'manualTick', min: 0.000001, max: 100000, step: 0.01 });

// ---- VWAP ------------------------------------------------------------------------
const SHOW_VWAP = input.bool('VWAP · Afficher', true);
const PRICE_SOURCE = input.select('VWAP · Prix retenu par bougie', 'hlc3', [
  { value: 'hlc3', label: '(Haut + Bas + Clôture) / 3' },
  { value: 'ohlc4', label: '(Ouverture + Haut + Bas + Clôture) / 4' },
  { value: 'hl2', label: '(Haut + Bas) / 2' },
  { value: 'close', label: 'Clôture' },
]);
const VWAP_COLOR = input.color('VWAP · Couleur', '#E91E63');
const VWAP_WIDTH = input.int('VWAP · Épaisseur', 2, { key: 'vwapWidth', min: 1, max: 8 });
const VWAP_LABEL = input.bool('VWAP · Étiquette de prix à droite', true);

// ---- Profil de volume -----------------------------------------------------------
const SHOW_PROFILE = input.bool('Profil · Afficher', true);
const PROFILE_SESSIONS = input.int('Profil · Séances affichées', 1, { key: 'profileSessions', min: 1, max: 5 });
const ROW_TICKS = input.int('Profil · Hauteur d’une ligne (ticks, 0 = auto selon l’instrument)', 0, { key: 'rowTicks', min: 0, max: 1000 });
const PROFILE_WIDTH = input.int('Profil · Largeur maximale (bougies)', 30, { key: 'profileWidth', min: 1, max: 500 });
const DISTRIBUTION = input.select('Profil · Répartition du volume', 'uniform', [
  { value: 'uniform', label: 'Uniforme du plus bas au plus haut de la bougie' },
  { value: 'typical', label: 'Tout au prix typique (H + B + C) / 3' },
]);
const VALUE_AREA_PCT = input.float('Profil · Value Area (% du volume)', 70, { key: 'valueAreaPct', min: 1, max: 100, step: 1 });
const PROFILE_COLOR = input.color('Profil · Couleur des lignes', 'rgba(158,158,168,0.35)');
const VA_COLOR = input.color('Profil · Couleur de la Value Area', 'rgba(233,30,99,0.55)');
const POC_BAR_COLOR = input.color('Profil · Couleur de la ligne du POC', 'rgba(233,30,99,0.90)');

// ---- POC, VAH, VAL ---------------------------------------------------------------
const SHOW_POC = input.bool('POC · Afficher la ligne', true);
const POC_COLOR = input.color('POC · Couleur', '#FFFFFF');
const POC_WIDTH = input.int('POC · Épaisseur', 1, { key: 'pocWidth', min: 1, max: 8 });
const POC_STYLE = input.select('POC · Style', 'dashed', [
  { value: 'dashed', label: 'Tirets' }, { value: 'dotted', label: 'Pointillés' }, { value: 'solid', label: 'Continue' },
]);
const POC_LABEL = input.bool('POC · Étiquette de prix à droite', true);
const SHOW_VA = input.bool('Value Area · Afficher VAH et VAL', false);
const VA_LINE_COLOR = input.color('Value Area · Couleur des lignes', 'rgba(233,30,99,0.75)');

// ---- Zones Supply / Demand sur pivots pondérés par le volume ---------------------------
const SHOW_ZONES = input.bool('Zones · Afficher', true);
const PIVOT_LEFT = input.int('Zones · Pivot : bougies à gauche', 8, { key: 'pivotLeft', min: 1, max: 100 });
const PIVOT_RIGHT = input.int('Zones · Pivot : bougies à droite', 4, { key: 'pivotRight', min: 1, max: 50 });
const ZONE_VOL_LENGTH = input.int('Zones · Volume : moyenne de référence (bougies)', 20, { key: 'zoneVolLength', min: 1, max: 500 });
const ZONE_MIN_VOL = input.float('Zones · Volume relatif minimum du pivot (0 = aucun filtre)', 1.2, { key: 'zoneMinVol', min: 0, max: 20, step: 0.1 });
const ATR_LENGTH = input.int('Zones · Période ATR', 14, { key: 'atrLength', min: 1, max: 500 });
const ZONE_BODY_BARS = input.int('Zones · Épaisseur : bougies autour du pivot', 2, { key: 'zoneBodyBars', min: 0, max: 50 });
const ZONE_MIN_DEPTH = input.float('Zones · Épaisseur minimale (multiple de l’ATR)', 0.3, { key: 'zoneMinDepthAtr', min: 0, max: 20, step: 0.05 });
const ZONE_MAX_DEPTH = input.float('Zones · Épaisseur maximale (multiple de l’ATR)', 1.5, { key: 'zoneMaxDepthAtr', min: 0.05, max: 20, step: 0.05 });
const ZONE_BREAK = input.select('Zones · Zone cassée par', 'close', [
  { value: 'close', label: 'Une clôture au-delà de son bord extérieur' },
  { value: 'wick', label: 'Une mèche au-delà de son bord extérieur' },
]);
const ZONE_MAX_AGE = input.int('Zones · Durée de vie maximale (bougies)', 300, { key: 'zoneMaxAge', min: 1, max: 100000 });
const ZONES_PER_SIDE = input.int('Zones · Nombre affiché par côté', 2, { key: 'zonesPerSide', min: 1, max: 10 });
const ZONE_SHOW_ENDED = input.bool('Zones · Afficher aussi les zones terminées (cassées, expirées, remplacées)', false);
const ZONE_SHOW_RATIO = input.bool('Zones · Afficher le volume relatif dans l’étiquette', true);
const SUPPLY_FILL = input.color('Zones · Supply : fond', 'rgba(233,30,99,0.14)');
const SUPPLY_BORDER = input.color('Zones · Supply : bord', 'rgba(233,30,99,0.45)');
const DEMAND_FILL = input.color('Zones · Demand : fond', 'rgba(158,158,168,0.18)');
const DEMAND_BORDER = input.color('Zones · Demand : bord', 'rgba(158,158,168,0.50)');
const ZONE_TEXT_COLOR = input.color('Zones · Couleur du texte', '#F8BBD0');

// ---- Affichage --------------------------------------------------------------------------
const RIGHT_PAD = input.int('Affichage · Prolonger zones et niveaux à droite (bougies)', 10, { key: 'rightPad', min: 0, max: 200 });
const LABEL_SIZE = input.int('Affichage · Taille des étiquettes (px)', 11, { key: 'labelSize', min: 7, max: 24 });
const SHOW_TABLE = input.bool('Affichage · Tableau récapitulatif', false);
const TABLE_POSITION = input.select('Affichage · Position du tableau', 'top-left', [
  { value: 'top-right', label: 'En haut à droite' }, { value: 'top-left', label: 'En haut à gauche' },
  { value: 'bottom-right', label: 'En bas à droite' }, { value: 'bottom-left', label: 'En bas à gauche' },
]);

// =============================================================================
//  CONSTANTES
// =============================================================================
const VERSION = '1.0.0';
const MS_MINUTE = 60000;
const MS_DAY = 86400000;
const DST_CACHE = {};
const MAX_ROWS = 200;                     // lignes de profil au maximum (boîtes Hyperprop : 2000 visibles)
const MAX_ENDED = 100;                    // zones terminées affichées au maximum
const PRESET_TICKS = { NQ: 0.25, GC: 0.1 };
const LABEL_BG = 'rgba(33,34,41,0.92)';
const TABLE_BG = 'rgba(14,17,23,0.88)';
const TABLE_BORDER = '#2A2E39';
const TABLE_TEXT = '#D1D4DC';
const TABLE_MUTED = '#787B86';
const TABLE_TITLE = '#F59E0B';
const END_REASON = { broken: 'cassée', expired: 'expirée', replaced: 'remplacée' };

// =============================================================================
//  POINT D'ENTRÉE
// =============================================================================
function compute(bars, inputs, hp, chart) {
  const ctx = chart || (hp && hp.chart) || {};
  if (!bars || !bars.length) return { plots: [] };
  const P = readParams(ctx);
  const A = analyze(bars, P);
  return buildOutput(A, P);
}

// =============================================================================
//  PARAMÈTRES
// =============================================================================
function readParams(ctx) {
  const P = {
    lastBar: LAST_BAR === 'clock' ? 'clock' : 'open',
    priceSource: PRICE_SOURCE,
    hidePartial: !!HIDE_PARTIAL, hideConnector: !!HIDE_CONNECTOR,
    showVwap: !!SHOW_VWAP, vwapColor: VWAP_COLOR, vwapWidth: int(VWAP_WIDTH), vwapLabel: !!VWAP_LABEL,
    showProfile: !!SHOW_PROFILE, profileSessions: Math.max(1, int(PROFILE_SESSIONS)),
    profileWidth: Math.max(1, int(PROFILE_WIDTH)),
    distribution: DISTRIBUTION === 'typical' ? 'typical' : 'uniform',
    valueAreaPct: num(VALUE_AREA_PCT, 'Value Area'),
    profileColor: PROFILE_COLOR, vaColor: VA_COLOR, pocBarColor: POC_BAR_COLOR,
    showPoc: !!SHOW_POC, pocColor: POC_COLOR, pocWidth: int(POC_WIDTH), pocStyle: POC_STYLE, pocLabel: !!POC_LABEL,
    showVa: !!SHOW_VA, vaLineColor: VA_LINE_COLOR,
    showZones: !!SHOW_ZONES, pivotLeft: Math.max(1, int(PIVOT_LEFT)), pivotRight: Math.max(1, int(PIVOT_RIGHT)),
    zoneVolLength: Math.max(1, int(ZONE_VOL_LENGTH)), zoneMinVol: num(ZONE_MIN_VOL, 'Volume relatif minimum'),
    atrLength: Math.max(1, int(ATR_LENGTH)), zoneBodyBars: Math.max(0, int(ZONE_BODY_BARS)),
    zoneMinDepthAtr: num(ZONE_MIN_DEPTH, 'Épaisseur minimale'), zoneMaxDepthAtr: num(ZONE_MAX_DEPTH, 'Épaisseur maximale'),
    zoneBreak: ZONE_BREAK === 'wick' ? 'wick' : 'close', zoneMaxAge: Math.max(1, int(ZONE_MAX_AGE)),
    zonesPerSide: Math.max(1, int(ZONES_PER_SIDE)), zoneShowEnded: !!ZONE_SHOW_ENDED, zoneShowRatio: !!ZONE_SHOW_RATIO,
    supplyFill: SUPPLY_FILL, supplyBorder: SUPPLY_BORDER, demandFill: DEMAND_FILL, demandBorder: DEMAND_BORDER,
    zoneTextColor: ZONE_TEXT_COLOR,
    rightPad: Math.max(0, int(RIGHT_PAD)), labelSize: int(LABEL_SIZE),
    showTable: !!SHOW_TABLE, tablePosition: TABLE_POSITION,
  };
  if (SESSION === 'globex') { P.session = 'globex'; P.sessionStartMin = 18 * 60; P.sessionEndMin = 17 * 60; }
  else if (SESSION === 'custom') {
    P.session = 'custom';
    P.sessionStartMin = parseHHMM(CUSTOM_START, 'début de la fenêtre libre');
    P.sessionEndMin = parseHHMM(CUSTOM_END, 'fin de la fenêtre libre');
  } else { P.session = 'rth'; P.sessionStartMin = 9 * 60 + 30; P.sessionEndMin = 16 * 60; }

  P.zoneBodyBars = Math.min(P.zoneBodyBars, P.pivotLeft, P.pivotRight);   // jamais au-delà des bougies du pivot
  if (!(P.zoneMinDepthAtr <= P.zoneMaxDepthAtr)) fail('l’épaisseur minimale des zones dépasse l’épaisseur maximale.');
  if (!(P.valueAreaPct > 0 && P.valueAreaPct <= 100)) fail('la Value Area doit être comprise entre 0 et 100 %.');

  // Tick : le graphique fait foi ; à défaut le préréglage du symbole, puis la valeur manuelle.
  const det = detectInstrument(ctx);
  const chartTick = +ctx.tickSize > 0 ? +ctx.tickSize : 0;
  P.tick = chartTick || (det.key ? PRESET_TICKS[det.key] : num(MANUAL_TICK, 'Taille du tick'));
  if (!(P.tick > 0)) fail('taille du tick invalide.');
  P.symbol = ctx.symbol ? String(ctx.symbol) : '';
  P.decimals = decimalsOf(P.tick);
  P.timeframeMs = +ctx.timeframeMs > 0 ? +ctx.timeframeMs : 0;
  P.rowTicks = int(ROW_TICKS) > 0 ? int(ROW_TICKS) : autoRowTicks(det, P.timeframeMs);
  return P;
}

// Hauteur de ligne du profil quand le réglage vaut 0 : NQ 2,5 points en 1 min et 5 points
// au-delà ; GC 0,5 puis 1 point ; autres instruments 10 puis 20 ticks.
function autoRowTicks(det, tfMs) {
  const fast = tfMs > 0 && tfMs <= 2 * MS_MINUTE;
  if (det.key === 'GC') return fast ? 5 : 10;
  return fast ? 10 : 20;
}

function fail(msg) { throw new Error('ILIAN MARKET MAP : ' + msg); }
function detectInstrument(ctx) {
  const raw = String(ctx.symbol || '').toUpperCase().replace(/^.*:/, '').replace(/^[^A-Z]+/, '');
  const m = /^(MNQ|NQ|MGC|GC)/.exec(raw);
  if (m) return { key: m[1].slice(-2) === 'NQ' ? 'NQ' : 'GC', micro: m[1].charAt(0) === 'M' };
  const desc = String(ctx.description || '').toUpperCase();
  if (/NASDAQ/.test(desc)) return { key: 'NQ', micro: /MICRO/.test(desc) };
  if (/GOLD/.test(desc)) return { key: 'GC', micro: /MICRO/.test(desc) };
  return { key: null, micro: false };
}
function num(v, label) {
  const x = typeof v === 'string' ? +v.replace(',', '.') : +v;
  if (!isFinite(x)) fail('valeur invalide pour « ' + label + ' ».');
  return x;
}
function int(v) { const x = Math.round(+v); return isFinite(x) ? x : 0; }
function parseHHMM(text, label) {
  const m = /^\s*(\d{1,2}):(\d{2})\s*$/.exec(String(text));
  if (!m || +m[1] > 23 || +m[2] > 59) fail('heure « ' + text + ' » invalide pour ' + label + ' (format HH:MM).');
  return +m[1] * 60 + +m[2];
}
function decimalsOf(tick) {
  for (let d = 0; d <= 8; d++) {
    const scaled = tick * Math.pow(10, d);
    if (Math.abs(scaled - Math.round(scaled)) < 1e-7) return d;
  }
  return 8;
}

// =============================================================================
//  ANALYSE (une seule passe causale ; testée hors plateforme)
// =============================================================================
function analyze(bars, P) {
  const n = bars.length;
  const A = { n: n };
  const T = A.T = new Float64Array(n);
  const O = A.O = new Float64Array(n), H = A.H = new Float64Array(n);
  const L = A.L = new Float64Array(n), C = A.C = new Float64Array(n), V = A.V = new Float64Array(n);
  let hasVolume = false;
  for (let i = 0; i < n; i++) {
    const b = bars[i];
    if (!b) fail('bougie ' + i + ' absente.');
    const t = toMs(b.time !== undefined ? b.time : b.t);
    const o = +b.o, h = +b.h, l = +b.l, c = +b.c;
    if (!isFinite(t) || !isFinite(o) || !isFinite(h) || !isFinite(l) || !isFinite(c)) {
      fail('bougie ' + i + ' illisible (champs time, o, h, l, c attendus).');
    }
    const v = b.v === undefined || b.v === null ? 0 : +b.v;
    T[i] = t; O[i] = o; H[i] = h; L[i] = l; C[i] = c;
    V[i] = isFinite(v) && v > 0 ? v : 0;
    if (V[i] > 0) hasVolume = true;
  }
  if (!hasVolume) fail('aucune bougie ne contient de volume : VWAP et profil de volume sont impossibles ici.');

  A.period = P.timeframeMs > 0 ? P.timeframeMs : inferPeriod(T);
  A.lastClosed = P.lastBar === 'clock' && Date.now() >= T[n - 1] + A.period;
  A.lastClosedIdx = A.lastClosed ? n - 1 : n - 2;

  computeSessionVwap(A, P);
  A.atr = seededAverage(trueRange(H, L, C, true), P.atrLength, 1 / P.atrLength);
  A.volPrev = rollingMeanPrev(V, P.zoneVolLength);
  A.sessions = listSessions(A);
  A.profiles = P.showProfile ? buildProfiles(A, P) : [];
  A.zones = P.showZones ? computeZones(A, P) : [];
  return A;
}

function toMs(x) {
  if (x === null || x === undefined) return NaN;
  if (typeof x === 'number') return x < 1e11 ? x * 1000 : x;
  if (typeof x.getTime === 'function') return x.getTime();
  if (typeof x === 'string') return Date.parse(x);
  return +x;
}
function nanArray(n) { const a = new Float64Array(n); a.fill(NaN); return a; }
function clamp01(x) { return x > 1 ? 1 : x > 0 ? x : 0; }
function inferPeriod(T) {
  let best = 0;
  const lim = Math.min(T.length, 500);
  for (let i = 1; i < lim; i++) {
    const d = T[i] - T[i - 1];
    if (d > 0 && (best === 0 || d < best)) best = d;
  }
  return best > 0 ? best : MS_MINUTE;
}
function computeSessionVwap(A, P) {
  const n = A.n;
  A.vwap = nanArray(n); A.sigma = nanArray(n); A.sessStartUtc = nanArray(n);
  A.sessFirst = new Int32Array(n).fill(-1); A.sessId = new Int32Array(n).fill(-1);
  A.isStart = new Uint8Array(n); A.partial = new Uint8Array(n); A.inSess = new Uint8Array(n);
  let sumW = 0, mean = 0, m2 = 0, active = false, curKey = null, part = false, first = -1, sid = -1, startUtc = NaN;
  for (let i = 0; i < n; i++) {
    const s = sessionOf(A.T[i], P.sessionStartMin, P.sessionEndMin);
    if (!s.inSession) { active = false; continue; }
    if (!active || s.key !== curKey) {
      sumW = 0; mean = 0; m2 = 0; active = true; curKey = s.key;
      A.isStart[i] = 1; first = i; sid++;
      startUtc = s.sessionStartUtc;
      part = i === 0 && A.T[0] > s.sessionStartUtc;   // seule la 1re session chargée peut être incomplète
    }
    A.inSess[i] = 1; A.sessFirst[i] = first; A.sessId[i] = sid;
    A.partial[i] = part ? 1 : 0; A.sessStartUtc[i] = startUtc;
    const w = A.V[i], x = barPrice(A, i, P.priceSource);
    if (w > 0) {
      const newW = sumW + w, delta = x - mean, newMean = mean + delta * (w / newW);
      m2 += w * delta * (x - newMean);
      mean = newMean; sumW = newW;
    }
    if (sumW > 0) {
      A.vwap[i] = mean;
      const variance = m2 / sumW;
      A.sigma[i] = Math.sqrt(variance > 0 ? variance : 0);
    }
  }
}
function barPrice(A, i, src) {
  if (src === 'close') return A.C[i];
  if (src === 'hl2') return (A.H[i] + A.L[i]) / 2;
  if (src === 'ohlc4') return (A.O[i] + A.H[i] + A.L[i] + A.C[i]) / 4;
  return (A.H[i] + A.L[i] + A.C[i]) / 3;
}
function usEasternOffsetMinutes(utcMs) {
  const year = new Date(utcMs).getUTCFullYear();
  let r = DST_CACHE[year];
  if (!r) {
    r = DST_CACHE[year] = {
      start: Date.UTC(year, 2, nthSunday(year, 2, 2), 7, 0),   // 2e dimanche de mars, 02:00 locale
      end: Date.UTC(year, 10, nthSunday(year, 10, 1), 6, 0),   // 1er dimanche de novembre, 02:00 locale
    };
  }
  return utcMs >= r.start && utcMs < r.end ? -240 : -300;
}
function nthSunday(year, month, nth) {
  const firstDow = new Date(Date.UTC(year, month, 1)).getUTCDay();
  return 1 + ((7 - firstDow) % 7) + 7 * (nth - 1);
}
function etMinutes(utcMs) {
  const et = utcMs + usEasternOffsetMinutes(utcMs) * MS_MINUTE;
  return ((et % MS_DAY) + MS_DAY) % MS_DAY / MS_MINUTE;
}
function sessionOf(utcMs, startMin, endMin) {
  const offsetMs = usEasternOffsetMinutes(utcMs) * MS_MINUTE;
  const shifted = utcMs + offsetMs - startMin * MS_MINUTE;
  const day = Math.floor(shifted / MS_DAY);
  const minutesInto = (shifted - day * MS_DAY) / MS_MINUTE;
  let length = ((endMin - startMin) % 1440 + 1440) % 1440;
  if (length === 0) length = 1440;
  return { inSession: minutesInto < length, key: day, sessionStartUtc: day * MS_DAY + startMin * MS_MINUTE - offsetMs };
}
function seededAverage(src, len, alpha) {
  const n = src.length, out = nanArray(n);
  let count = 0, sum = 0, prev = NaN;
  for (let i = 0; i < n; i++) {
    const x = src[i];
    if (!isFinite(x)) continue;
    if (prev !== prev) {
      sum += x; count++;
      if (count === len) { prev = sum / len; out[i] = prev; }
    } else {
      prev = alpha * x + (1 - alpha) * prev;
      out[i] = prev;
    }
  }
  return out;
}
function trueRange(H, L, C, firstIsRange) {
  const n = H.length, tr = nanArray(n);
  for (let i = 0; i < n; i++) {
    if (i === 0) { if (firstIsRange) tr[0] = H[0] - L[0]; continue; }
    tr[i] = Math.max(H[i] - L[i], Math.abs(H[i] - C[i - 1]), Math.abs(L[i] - C[i - 1]));
  }
  return tr;
}
function rollingMeanPrev(V, len) {
  const n = V.length, out = nanArray(n);
  let sum = 0;
  for (let i = 0; i < n; i++) {
    if (i >= len) out[i] = sum / len;   // moyenne des len bougies PRÉCÉDENTES
    sum += V[i];
    if (i >= len) sum -= V[i - len];
  }
  return out;
}

function listSessions(A) {
  const sessions = [];
  for (let i = 0; i < A.n; i++) {
    const sid = A.sessId[i];
    if (sid < 0) continue;
    const s = sessions[sid];
    if (!s) sessions[sid] = { id: sid, first: i, last: i, partial: A.partial[i] === 1, startUtc: A.sessStartUtc[i] };
    else s.last = i;
  }
  return sessions;
}

// =============================================================================
//  PROFIL DE VOLUME
// =============================================================================
// Les plus récentes séances d'abord. Une séance incomplète du début n'a pas de profil
// fiable (il lui manque des bougies) : masquée comme sa VWAP.
function buildProfiles(A, P) {
  const out = [];
  const lastId = A.sessions.length - 1;
  for (let k = lastId; k >= 0 && out.length < P.profileSessions; k--) {
    const s = A.sessions[k];
    if (!s) continue;
    if (P.hidePartial && s.partial) continue;
    const pr = computeProfile(A, P, s);
    if (pr) { pr.current = k === lastId; out.push(pr); }
  }
  return out;
}

// Lignes de hauteur rowTicks × tick, alignées sur la grille de prix (multiples de la
// hauteur de ligne). Le volume d'une bougie est réparti au prorata de la hauteur de sa
// mèche couverte par chaque ligne (« uniform ») ou versé sur le prix typique.
function computeProfile(A, P, s) {
  const tick = P.tick, eps = 1e-9;
  let lo = Infinity, hi = -Infinity;
  for (let i = s.first; i <= s.last; i++) {
    if (A.L[i] < lo) lo = A.L[i];
    if (A.H[i] > hi) hi = A.H[i];
  }
  let rowTicks = P.rowTicks, rowH = rowTicks * tick;
  // Une ligne couvre [bas, haut[ ; un plus haut exactement sur une frontière n'ouvre pas de ligne vide au-dessus.
  const rowRange = function () {
    const a = Math.floor(lo / rowH + eps);
    return [a, Math.max(a, Math.ceil(hi / rowH - eps) - 1)];
  };
  let rr = rowRange(), r0 = rr[0], r1 = rr[1];
  while (r1 - r0 + 1 > MAX_ROWS) {
    rowTicks *= 2; rowH = rowTicks * tick;
    rr = rowRange(); r0 = rr[0]; r1 = rr[1];
  }
  const nRows = r1 - r0 + 1;
  const vol = new Float64Array(nRows);
  const rowOf = function (x) { return Math.min(nRows - 1, Math.max(0, Math.floor(x / rowH + eps) - r0)); };
  for (let i = s.first; i <= s.last; i++) {
    const v = A.V[i];
    if (!(v > 0)) continue;
    const a = A.L[i], b = A.H[i];
    if (P.distribution === 'typical' || !(b - a > tick * 1e-6)) {
      vol[rowOf(P.distribution === 'typical' ? (a + b + A.C[i]) / 3 : (a + b) / 2)] += v;
      continue;
    }
    const ra = rowOf(a), rb = rowOf(b);
    for (let r = ra; r <= rb; r++) {
      const rowLo = (r + r0) * rowH, rowHi = rowLo + rowH;
      const ov = Math.min(b, rowHi) - Math.max(a, rowLo);
      if (ov > 0) vol[r] += v * ov / (b - a);
    }
  }
  let total = 0, poc = 0;
  for (let r = 0; r < nRows; r++) { total += vol[r]; if (vol[r] > vol[poc]) poc = r; }
  if (!(total > 0)) return null;

  // Value Area : on part du POC et on ajoute, de chaque côté, la paire de lignes la plus
  // fournie (méthode Market Profile) jusqu'à atteindre le pourcentage demandé.
  const target = total * P.valueAreaPct / 100;
  let vl = poc, vh = poc, acc = vol[poc];
  while (acc < target && (vl > 0 || vh < nRows - 1)) {
    const up = (vh + 1 < nRows ? vol[vh + 1] : 0) + (vh + 2 < nRows ? vol[vh + 2] : 0);
    const dn = (vl - 1 >= 0 ? vol[vl - 1] : 0) + (vl - 2 >= 0 ? vol[vl - 2] : 0);
    const goUp = vh + 1 < nRows && (vl - 1 < 0 || up >= dn);
    if (goUp) {
      acc += vol[vh + 1]; vh++;
      if (vh + 1 < nRows && acc < target) { acc += vol[vh + 1]; vh++; }
    } else {
      acc += vol[vl - 1]; vl--;
      if (vl - 1 >= 0 && acc < target) { acc += vol[vl - 1]; vl--; }
    }
  }
  const rows = [];
  for (let r = 0; r < nRows; r++) {
    const rowLo = +((r + r0) * rowH).toFixed(8);
    rows.push({ lo: rowLo, hi: +(rowLo + rowH).toFixed(8), vol: vol[r], inVa: r >= vl && r <= vh });
  }
  const snap = function (x) { return +(Math.round(x / tick) * tick).toFixed(P.decimals); };
  return {
    session: s, rows: rows, rowH: rowH, rowTicks: rowTicks, total: total,
    pocIdx: poc, poc: snap((rows[poc].lo + rows[poc].hi) / 2),
    vah: rows[vh].hi, val: rows[vl].lo, vaVolume: acc, current: false,
  };
}

// =============================================================================
//  ZONES SUPPLY / DEMAND SUR PIVOTS PONDÉRÉS PAR LE VOLUME
// =============================================================================
// d = +1 : SUPPLY (pivot haut, zone au-dessus du prix) ; d = -1 : DEMAND (pivot bas).
// Une seule règle écrite avec d : DEMAND est le miroir exact de SUPPLY.
//
//   pivot p     : X[p] strictement plus extrême que les pivotLeft bougies d'avant et au moins
//                 aussi extrême que les pivotRight d'après -> CONNU à k = p + pivotRight
//   volume      : ratio = volume moyen par bougie de la fenêtre [p - L, p + R] divisé par la
//                 moyenne des zoneVolLength bougies qui la précèdent ; refus si < zoneMinVol
//   zone        : bord extérieur = extrême du pivot ; bord intérieur = prix moyen des corps
//                 de bougie de la fenêtre (haut du corps pour SUPPLY, bas pour DEMAND)
//                 PONDÉRÉ PAR LE VOLUME, avec une épaisseur bornée en ATR
//   vie         : dessinée à partir de la bougie k + 1 ; terminée quand le bord extérieur est
//                 cassé, après zoneMaxAge bougies, ou remplacée par une zone voisine plus
//                 fournie en volume
// Seules les bougies closes comptent : la dernière bougie (en cours) ne crée ni ne casse rien.
function computeZones(A, P) {
  const zones = [];
  const active = [[], []];          // 0 : SUPPLY, 1 : DEMAND
  const last = A.lastClosedIdx;
  const Lp = P.pivotLeft, Rp = P.pivotRight;
  for (let i = 0; i <= last; i++) {
    // 1. Vie des zones déjà connues (créées à une bougie antérieure)
    for (let s = 0; s < 2; s++) {
      const keep = [];
      for (let q = 0; q < active[s].length; q++) {
        const z = active[s][q];
        const src = P.zoneBreak === 'wick' ? (z.d > 0 ? A.H[i] : A.L[i]) : A.C[i];
        if (z.d * (src - z.outer) > 0) { z.end = i; z.endReason = 'broken'; }
        else if (i - z.k > P.zoneMaxAge) { z.end = i; z.endReason = 'expired'; }
        else keep.push(z);
      }
      active[s] = keep;
    }
    // 2. Pivots que la bougie i vient de confirmer
    const p = i - Rp;
    if (p - Lp < 0) continue;
    for (let s = 0; s < 2; s++) {
      const d = s === 0 ? 1 : -1;
      const z = zoneAt(A, P, d, p, i);
      if (!z) continue;
      const list = active[s], overlapped = [];
      for (let q = 0; q < list.length; q++) {
        if (Math.min(list[q].top, z.top) > Math.max(list[q].bottom, z.bottom)) overlapped.push(list[q]);
      }
      let stronger = false;
      for (let q = 0; q < overlapped.length; q++) if (overlapped[q].ratio > z.ratio) stronger = true;
      if (stronger) continue;                                // une zone voisine plus fournie existe déjà
      for (let q = 0; q < overlapped.length; q++) { overlapped[q].end = i; overlapped[q].endReason = 'replaced'; }
      active[s] = list.filter(function (o) { return overlapped.indexOf(o) < 0; });
      active[s].push(z);
      zones.push(z);
    }
  }
  return zones;
}

// Zone du pivot p côté d, connue à la bougie k (null si ce n'est pas un pivot ou s'il est refusé).
function zoneAt(A, P, d, p, k) {
  const X = d > 0 ? A.H : A.L, Lp = P.pivotLeft, Rp = P.pivotRight;
  const x = d * X[p];
  for (let j = 1; j <= Lp; j++) if (!(x > d * X[p - j])) return null;
  for (let j = 1; j <= Rp; j++) if (!(x >= d * X[p + j])) return null;
  const w0 = p - Lp, w1 = p + Rp, width = Lp + Rp + 1;
  let vSum = 0, vEdge = 0, edgeSum = 0;
  for (let j = w0; j <= w1; j++) vSum += A.V[j];
  // Bord intérieur : moyenne, pondérée par le volume, des bords de corps des bougies autour du pivot.
  for (let j = p - P.zoneBodyBars; j <= p + P.zoneBodyBars; j++) {
    const edge = d > 0 ? Math.max(A.O[j], A.C[j]) : Math.min(A.O[j], A.C[j]);
    vEdge += A.V[j]; edgeSum += A.V[j] * edge;
  }
  const atr = A.atr[k], ref = A.volPrev[w0];
  if (!(vSum > 0) || !(vEdge > 0) || !(atr > 0) || !(ref > 0)) return null;     // historique insuffisant : pas de zone
  const ratio = vSum / width / ref;
  if (ratio < P.zoneMinVol) return null;
  const outer = X[p];
  const depth = Math.min(P.zoneMaxDepthAtr * atr, Math.max(P.zoneMinDepthAtr * atr, d * (outer - edgeSum / vEdge)));
  const inner = +(Math.round((outer - d * depth) / P.tick) * P.tick).toFixed(P.decimals);
  return {
    d: d, side: d > 0 ? 'SUPPLY' : 'DEMAND', p: p, k: k, outer: outer, inner: inner,
    top: d > 0 ? outer : inner, bottom: d > 0 ? inner : outer,
    ratio: ratio, end: -1, endReason: '',
  };
}

// =============================================================================
//  AFFICHAGE
// =============================================================================
function showBar(A, P, i) {
  return A.inSess[i] === 1 && !(P.hidePartial && A.partial[i]) && !(P.hideConnector && A.isStart[i]);
}

function buildOutput(A, P) {
  const n = A.n, i = n - 1;
  const xr = n - 1 + P.rightPad;                    // bord droit des zones, lignes et étiquettes
  const out = { plots: [], boxes: [], lines: [], labels: [], tables: [] };
  const fp = function (x) { return fmtPrice(x, P); };

  // VWAP
  const vwapNow = A.inSess[i] === 1 && !(P.hidePartial && A.partial[i]) && isFinite(A.vwap[i]) ? A.vwap[i] : NaN;
  if (P.showVwap) {
    const values = new Array(n);
    for (let k = 0; k < n; k++) values[k] = showBar(A, P, k) && isFinite(A.vwap[k]) ? A.vwap[k] : null;
    out.plots.push({ title: 'VWAP', values: values, color: P.vwapColor, width: P.vwapWidth, style: 'line' });
    if (P.vwapLabel && isFinite(vwapNow)) {
      if (P.rightPad > 0) out.lines.push({ x1: i, y1: vwapNow, x2: xr, y2: vwapNow, color: fade(P.vwapColor, 0.5), width: 1, style: 'dotted' });
      out.labels.push({ x: xr, y: vwapNow, text: 'VWAP ' + fp(vwapNow), color: LABEL_BG, textColor: P.vwapColor, anchor: 'right', size: P.labelSize });
    }
  }

  // Profil de volume : une boîte par ligne, de la première bougie de la séance vers la droite
  for (let k = 0; k < A.profiles.length; k++) {
    const pr = A.profiles[k], s = pr.session;
    let vmax = 0;
    for (let r = 0; r < pr.rows.length; r++) if (pr.rows[r].vol > vmax) vmax = pr.rows[r].vol;
    const x1 = s.first - 0.5;
    if (P.showProfile) {
      for (let r = pr.rows.length - 1; r >= 0; r--) {
        const row = pr.rows[r];
        if (!(row.vol > 0)) continue;
        const color = r === pr.pocIdx ? P.pocBarColor : row.inVa ? P.vaColor : P.profileColor;
        out.boxes.push({ x1: x1, x2: x1 + Math.max(0.3, P.profileWidth * row.vol / vmax), y1: row.hi, y2: row.lo,
          bg: color, border: 'rgba(0,0,0,0)', borderWidth: 0 });
      }
    }
    // POC, VAH, VAL : jusqu'au bord droit pour la séance la plus récente, sinon jusqu'à sa dernière bougie
    const x2 = pr.current ? xr : s.last + 0.5;
    if (P.showPoc) {
      out.lines.push({ x1: x1, y1: pr.poc, x2: x2, y2: pr.poc, color: P.pocColor, width: P.pocWidth, style: P.pocStyle });
      if (P.pocLabel && pr.current) out.labels.push({ x: xr, y: pr.poc, text: 'POC ' + fp(pr.poc), color: LABEL_BG, textColor: P.pocColor, anchor: 'right', size: P.labelSize });
    }
    if (P.showVa) {
      out.lines.push({ x1: x1, y1: pr.vah, x2: x2, y2: pr.vah, color: P.vaLineColor, width: 1, style: 'dotted' });
      out.lines.push({ x1: x1, y1: pr.val, x2: x2, y2: pr.val, color: P.vaLineColor, width: 1, style: 'dotted' });
      if (pr.current) {
        out.labels.push({ x: xr, y: pr.vah, text: 'VAH ' + fp(pr.vah), color: LABEL_BG, textColor: P.vaLineColor, anchor: 'right', size: P.labelSize });
        out.labels.push({ x: xr, y: pr.val, text: 'VAL ' + fp(pr.val), color: LABEL_BG, textColor: P.vaLineColor, anchor: 'right', size: P.labelSize });
      }
    }
  }

  // Zones : les plus récentes d'abord (la limite de 2000 boîtes garde ainsi les plus récentes)
  const shown = shownZones(A, P);
  for (let k = 0; k < shown.length; k++) {
    const z = shown[k], ended = z.end >= 0;
    const fill = ended ? fade(z.d > 0 ? P.supplyFill : P.demandFill, 0.5) : (z.d > 0 ? P.supplyFill : P.demandFill);
    const border = ended ? fade(z.d > 0 ? P.supplyBorder : P.demandBorder, 0.5) : (z.d > 0 ? P.supplyBorder : P.demandBorder);
    let text = z.d > 0 ? 'Supply' : 'Demand';
    if (P.zoneShowRatio) text += ' ' + z.ratio.toFixed(1) + '×';
    if (ended) text += ' · ' + END_REASON[z.endReason];
    out.boxes.push({ x1: z.k + 0.5, x2: ended ? z.end + 0.5 : xr + 0.5, y1: z.top, y2: z.bottom,
      bg: fill, border: border, borderWidth: 1, text: text, textColor: ended ? fade(P.zoneTextColor, 0.6) : P.zoneTextColor });
  }

  if (P.showTable) out.tables.push(buildTable(A, P, vwapNow));
  return out;
}

// Zones à dessiner : les zonesPerSide plus récentes encore actives de chaque côté (+ les terminées en option).
function shownZones(A, P) {
  const act = [[], []], ended = [];
  for (let k = A.zones.length - 1; k >= 0; k--) {          // de la plus récente à la plus ancienne
    const z = A.zones[k], s = z.d > 0 ? 0 : 1;
    if (z.end < 0) { if (act[s].length < P.zonesPerSide) act[s].push(z); }
    else if (P.zoneShowEnded && ended.length < MAX_ENDED) ended.push(z);
  }
  const list = act[0].concat(act[1]);
  list.sort(function (a, b) { return b.k - a.k; });
  return list.concat(ended);
}

function buildTable(A, P, vwapNow) {
  const rows = [];
  const row = function (label, value, color) { rows.push([{ text: label, color: TABLE_MUTED }, { text: value, color: color || TABLE_TEXT }]); };
  rows.push([{ text: 'ILIAN MARKET MAP', color: TABLE_TITLE }, { text: 'v' + VERSION, color: TABLE_MUTED, align: 'right' }]);
  const i = A.n - 1;
  const name = P.session === 'rth' ? 'RTH' : P.session === 'globex' ? 'Globex' : hhmm(P.sessionStartMin) + '–' + hhmm(P.sessionEndMin);
  row('Session', (P.symbol ? P.symbol + ' · ' : '') + name + (A.inSess[i] === 1 ? '' : ' · hors session'));
  row('VWAP', isFinite(vwapNow) ? fmtPrice(vwapNow, P) : '—', P.vwapColor);
  const pr = A.profiles.length ? A.profiles[0] : null;
  row('POC', pr ? fmtPrice(pr.poc, P) : '—', P.pocColor);
  row('VAH / VAL', pr ? fmtPrice(pr.vah, P) + ' / ' + fmtPrice(pr.val, P) : '—');
  if (pr) row('Value Area', P.valueAreaPct + ' % du volume · lignes de ' + pr.rowTicks + ' ticks');
  for (let s = 0; s < 2; s++) {
    let z = null;
    for (let k = A.zones.length - 1; k >= 0 && !z; k--) if (A.zones[k].end < 0 && A.zones[k].d === (s === 0 ? 1 : -1)) z = A.zones[k];
    row(s === 0 ? 'Supply' : 'Demand', z ? fmtPrice(z.top, P) + ' – ' + fmtPrice(z.bottom, P) + ' · ' + z.ratio.toFixed(1) + '× · depuis ' + hhmm(etMinutes(A.T[z.k])) + ' NY' : 'aucune',
      z ? fade(z.d > 0 ? P.supplyBorder : P.demandBorder, 1) : TABLE_MUTED);
  }
  return { position: P.tablePosition, cells: rows, bg: TABLE_BG, border: TABLE_BORDER, textColor: TABLE_TEXT, size: Math.max(7, P.labelSize), align: 'left' };
}

// =============================================================================
//  FORMATAGE
// =============================================================================
function fmtPrice(x, P) {
  if (x === null || !isFinite(x)) return '—';
  const parts = x.toFixed(P.decimals).split('.');
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return parts.join('.');
}
function pad2(x) { return (x < 10 ? '0' : '') + x; }
function hhmm(min) { const m = Math.round(min) % 1440; return pad2(Math.floor(m / 60)) + ':' + pad2(m % 60); }
function fade(color, alpha) {
  const c = String(color || '').trim();
  let m = /^#([0-9a-f]{3})$/i.exec(c);
  if (m) {
    const h = m[1];
    return 'rgba(' + parseInt(h[0] + h[0], 16) + ',' + parseInt(h[1] + h[1], 16) + ',' + parseInt(h[2] + h[2], 16) + ',' + alpha + ')';
  }
  m = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(c);
  if (m) {
    const h = m[1];
    return 'rgba(' + parseInt(h.slice(0, 2), 16) + ',' + parseInt(h.slice(2, 4), 16) + ',' + parseInt(h.slice(4, 6), 16) + ',' + alpha + ')';
  }
  m = /^rgba?\(([^,]+),([^,]+),([^,)]+)/i.exec(c);
  if (m) return 'rgba(' + m[1].trim() + ',' + m[2].trim() + ',' + m[3].trim() + ',' + alpha + ')';
  return c;
}
