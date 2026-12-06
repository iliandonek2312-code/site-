// =============================================================================
//  ILIAN VWAP BANDES — Hyperprop Script (outil léger, sans signaux)
//  Moteur VWAP de l'étape 1 d'ILIAN VWAP MEAN REVERSION PRO, conservé seul :
//  l'indicateur complet est ../ilian_vwap_mr_pro.js
//    - VWAP de session pondérée par le volume
//    - écarts-types pondérés par le volume, bandes ±1 / ±2 / ±3 σ
//    - session CME Globex (18:00 heure de New York), RTH actions US, ou fenêtre libre
//    - masquage individuel, couleurs et épaisseurs
//
//  Calcul BAR-BASED : un point (prix représentatif, volume) par bougie. C'est une
//  APPROXIMATION de la VWAP transaction par transaction : les scripts Hyperprop
//  reçoivent des bougies, pas les transactions.
//
//  Aucun ordre n'est passé. La valeur d'une bougie ne dépend que des bougies
//  précédentes et d'elle-même : une bougie close ne change jamais. Seule la
//  bougie en cours bouge jusqu'à sa clôture.
//
//  Contrat Hyperprop Script (docs.hyperprop.com/indicators) : réglages déclarés
//  par input.* en tête de script, compute(bars, inputs, hp, chart), bougies
//  { time: Date, o, h, l, c, v? }, retour { plots: [...] }.
//  Installation : Indicators -> My scripts -> Create script -> coller -> Overlay
//  -> Save & add to chart.
// =============================================================================

// -----------------------------------------------------------------------------
// Valeurs par défaut (une seule liste, reprise par les déclarations ci-dessous).
// -----------------------------------------------------------------------------
var DEFAULTS = {
  session: 'globex',        // 'globex' : 18:00 -> 17:00 heure de New York (session CME)
                            // 'rth'    : 09:30 -> 16:00 heure de New York (actions US)
                            // 'custom' : customStart -> customEnd, heure de New York
  customStart: '08:20',     // ex. GC (COMEX) : 08:20 -> 13:30
  customEnd: '13:30',
  priceSource: 'hlc3',      // 'hlc3' (H+L+C)/3 | 'ohlc4' | 'hl2' | 'close'
  bandMultiplier1: 1,
  bandMultiplier2: 2,
  bandMultiplier3: 3,
  showVwap: true,
  showUpper1: true, showLower1: true,
  showUpper2: true, showLower2: true,
  showUpper3: true, showLower3: true,
  hideSessionConnector: true, // ne pas tracer la 1re bougie de session (évite un trait vertical)
  hidePartialSession: true,   // ne rien tracer pour une session commencée avant les données chargées
  vwapColor: '#F59E0B', vwapWidth: 2,
  upper1Color: '#F08080', lower1Color: '#90EE90', band1Width: 1,
  upper2Color: '#CD5C5C', lower2Color: '#3CB371', band2Width: 1,
  upper3Color: '#FF3B30', lower3Color: '#32CD32', band3Width: 2
};

// -----------------------------------------------------------------------------
// Réglages : le panneau de réglages Hyperprop est généré par ces déclarations.
// -----------------------------------------------------------------------------
const IN_SESSION = input.select('Session', DEFAULTS.session, [
  { value: 'globex', label: 'CME Globex : 18:00 -> 17:00 New York' },
  { value: 'rth', label: 'RTH : 09:30 -> 16:00 New York' },
  { value: 'custom', label: 'Fenêtre libre (heures ci-dessous)' },
]);
const IN_CUSTOM_START = input.string('Début de la fenêtre libre (HH:MM New York)', DEFAULTS.customStart);
const IN_CUSTOM_END = input.string('Fin de la fenêtre libre (HH:MM New York)', DEFAULTS.customEnd);
const IN_PRICE_SOURCE = input.select('Prix retenu par bougie', DEFAULTS.priceSource, [
  { value: 'hlc3', label: '(Haut + Bas + Clôture) / 3' },
  { value: 'ohlc4', label: '(Ouverture + Haut + Bas + Clôture) / 4' },
  { value: 'hl2', label: '(Haut + Bas) / 2' },
  { value: 'close', label: 'Clôture' },
]);
const IN_M1 = input.float('Bande 1 (multiple de sigma)', DEFAULTS.bandMultiplier1, { key: 'bandMultiplier1', min: 0.1, max: 10, step: 0.1 });
const IN_M2 = input.float('Bande 2 (multiple de sigma)', DEFAULTS.bandMultiplier2, { key: 'bandMultiplier2', min: 0.1, max: 10, step: 0.1 });
const IN_M3 = input.float('Bande 3 (multiple de sigma)', DEFAULTS.bandMultiplier3, { key: 'bandMultiplier3', min: 0.1, max: 10, step: 0.1 });
const IN_SHOW_VWAP = input.bool('Afficher la VWAP', DEFAULTS.showVwap);
const IN_SHOW_UP1 = input.bool('Afficher la bande haute 1', DEFAULTS.showUpper1);
const IN_SHOW_DN1 = input.bool('Afficher la bande basse 1', DEFAULTS.showLower1);
const IN_SHOW_UP2 = input.bool('Afficher la bande haute 2', DEFAULTS.showUpper2);
const IN_SHOW_DN2 = input.bool('Afficher la bande basse 2', DEFAULTS.showLower2);
const IN_SHOW_UP3 = input.bool('Afficher la bande haute 3', DEFAULTS.showUpper3);
const IN_SHOW_DN3 = input.bool('Afficher la bande basse 3', DEFAULTS.showLower3);
const IN_HIDE_CONNECTOR = input.bool('Couper les lignes entre deux sessions', DEFAULTS.hideSessionConnector);
const IN_HIDE_PARTIAL = input.bool('Masquer la session incomplète du début', DEFAULTS.hidePartialSession);
const IN_VWAP_COLOR = input.color('Couleur de la VWAP', DEFAULTS.vwapColor);
const IN_VWAP_WIDTH = input.int('Épaisseur de la VWAP', DEFAULTS.vwapWidth, { key: 'vwapWidth', min: 1, max: 8 });
const IN_UP1_COLOR = input.color('Couleur de la bande haute 1', DEFAULTS.upper1Color);
const IN_DN1_COLOR = input.color('Couleur de la bande basse 1', DEFAULTS.lower1Color);
const IN_B1_WIDTH = input.int('Épaisseur des bandes 1', DEFAULTS.band1Width, { key: 'band1Width', min: 1, max: 8 });
const IN_UP2_COLOR = input.color('Couleur de la bande haute 2', DEFAULTS.upper2Color);
const IN_DN2_COLOR = input.color('Couleur de la bande basse 2', DEFAULTS.lower2Color);
const IN_B2_WIDTH = input.int('Épaisseur des bandes 2', DEFAULTS.band2Width, { key: 'band2Width', min: 1, max: 8 });
const IN_UP3_COLOR = input.color('Couleur de la bande haute 3', DEFAULTS.upper3Color);
const IN_DN3_COLOR = input.color('Couleur de la bande basse 3', DEFAULTS.lower3Color);
const IN_B3_WIDTH = input.int('Épaisseur des bandes 3', DEFAULTS.band3Width, { key: 'band3Width', min: 1, max: 8 });

// Réglages en vigueur, sous les noms internes du moteur.
function currentSettings() {
  return {
    session: IN_SESSION, customStart: IN_CUSTOM_START, customEnd: IN_CUSTOM_END, priceSource: IN_PRICE_SOURCE,
    bandMultiplier1: IN_M1, bandMultiplier2: IN_M2, bandMultiplier3: IN_M3,
    showVwap: IN_SHOW_VWAP, showUpper1: IN_SHOW_UP1, showLower1: IN_SHOW_DN1, showUpper2: IN_SHOW_UP2,
    showLower2: IN_SHOW_DN2, showUpper3: IN_SHOW_UP3, showLower3: IN_SHOW_DN3,
    hideSessionConnector: IN_HIDE_CONNECTOR, hidePartialSession: IN_HIDE_PARTIAL,
    vwapColor: IN_VWAP_COLOR, vwapWidth: IN_VWAP_WIDTH,
    upper1Color: IN_UP1_COLOR, lower1Color: IN_DN1_COLOR, band1Width: IN_B1_WIDTH,
    upper2Color: IN_UP2_COLOR, lower2Color: IN_DN2_COLOR, band2Width: IN_B2_WIDTH,
    upper3Color: IN_UP3_COLOR, lower3Color: IN_DN3_COLOR, band3Width: IN_B3_WIDTH
  };
}

// Horodatage d'une bougie = son OUVERTURE (convention des graphiques Hyperprop :
// la documentation ombre les séances à partir de bars[i].time).
var TIME_IS_BAR_OPEN = true;

var MS_PER_MINUTE = 60000;
var MS_PER_DAY = 86400000;

// =============================================================================
//  Point d'entrée appelé par Hyperprop
// =============================================================================
function compute(bars, inputs, hp, chart) {
  return computeWithSettings(bars, currentSettings());
}

function computeWithSettings(bars, settings) {
  var cfg = readConfig(settings);
  var res = computeVwap(bars, cfg);
  return { plots: buildPlots(res, cfg) };
}

// =============================================================================
//  Moteur VWAP (fonctions pures, testées hors plateforme)
// =============================================================================

/**
 * Calcule VWAP, σ et bandes pour chaque bougie.
 * Renvoie des tableaux de même longueur que bars (null = pas de valeur) :
 *   vwap, sigma, up1..up3, dn1..dn3, plus sessionStart (bool) et partial (bool).
 */
function computeVwap(bars, cfg) {
  if (!bars || typeof bars.length !== 'number') {
    throw new Error('ILIAN VWAP : "bars" n\'est pas une liste de bougies.');
  }
  var n = bars.length;
  var out = {
    vwap: new Array(n), sigma: new Array(n), volume: new Array(n),
    up1: new Array(n), up2: new Array(n), up3: new Array(n),
    dn1: new Array(n), dn2: new Array(n), dn3: new Array(n),
    sessionStart: new Array(n), partial: new Array(n), inSession: new Array(n)
  };
  if (n === 0) return out;

  validateBar(bars[0]);
  var anyVolume = false;
  for (var q = 0; q < n && !anyVolume; q++) if (+bars[q].v > 0) anyVolume = true;
  if (!anyVolume) {
    throw new Error('ILIAN VWAP : aucune bougie ne contient de volume (champ v) : '
      + 'une VWAP pondérée par le volume est impossible sur ce symbole / cette unité de temps.');
  }

  // État de la session courante : moyenne et variance pondérées (algorithme de West).
  var sumW = 0, mean = 0, m2 = 0;
  var active = false, currentKey = null, partial = false;

  for (var i = 0; i < n; i++) {
    var b = bars[i];
    var t = barTimeMs(b);
    // Instant situé DANS la bougie : son ouverture, ou 1 ms avant sa clôture.
    // Les limites de session tombant sur des limites de bougie, cela suffit à
    // classer la bougie, sans rien déduire des bougies suivantes.
    var inside = TIME_IS_BAR_OPEN ? t : t - 1;
    var s = sessionOf(inside, cfg.sessionStartMin, cfg.sessionEndMin);

    out.inSession[i] = s.inSession;
    out.sessionStart[i] = false;
    out.partial[i] = false;

    if (!s.inSession) {
      active = false;
      setNull(out, i);
      continue;
    }

    if (!active || s.key !== currentKey) {
      sumW = 0; mean = 0; m2 = 0;
      active = true;
      currentKey = s.key;
      out.sessionStart[i] = true;
      // Seule la session de la toute première bougie chargée peut être incomplète.
      partial = (i === 0) && firstBarOpen(bars) > s.sessionStartUtc;
    }
    out.partial[i] = partial;

    // Ajout de l'observation (prix représentatif, volume) — West (1979).
    var w = b.v === undefined || b.v === null ? 0 : +b.v;
    var x = representativePrice(b, cfg.priceSource);
    if (w > 0 && isFinite(w) && isFinite(x)) {
      var newW = sumW + w;
      var delta = x - mean;
      var newMean = mean + delta * (w / newW);
      m2 += w * delta * (x - newMean);
      mean = newMean;
      sumW = newW;
    }

    if (sumW <= 0) {
      setNull(out, i);
      continue;
    }

    var variance = m2 / sumW;
    var sd = Math.sqrt(variance > 0 ? variance : 0);
    out.vwap[i] = mean;
    out.sigma[i] = sd;
    out.volume[i] = sumW;
    out.up1[i] = mean + cfg.m1 * sd; out.dn1[i] = mean - cfg.m1 * sd;
    out.up2[i] = mean + cfg.m2 * sd; out.dn2[i] = mean - cfg.m2 * sd;
    out.up3[i] = mean + cfg.m3 * sd; out.dn3[i] = mean - cfg.m3 * sd;
  }
  return out;
}

function setNull(out, i) {
  out.vwap[i] = null; out.sigma[i] = null; out.volume[i] = null;
  out.up1[i] = null; out.up2[i] = null; out.up3[i] = null;
  out.dn1[i] = null; out.dn2[i] = null; out.dn3[i] = null;
}

function representativePrice(b, source) {
  var o = +b.o, h = +b.h, l = +b.l, c = +b.c;
  if (source === 'close') return c;
  if (source === 'hl2') return (h + l) / 2;
  if (source === 'ohlc4') return (o + h + l + c) / 4;
  return (h + l + c) / 3;
}

// Ouverture de la 1re bougie chargée (utilisée seulement pour repérer une session
// commencée avant les données). Horodatage à la clôture : on retire la durée d'une
// bougie, estimée par le plus petit écart entre bougies consécutives.
function firstBarOpen(bars) {
  var t = barTimeMs(bars[0]);
  return TIME_IS_BAR_OPEN ? t : t - inferBarPeriodMs(bars);
}

// Plus petit écart positif entre bougies consécutives (les trous de cotation sont plus grands).
function inferBarPeriodMs(bars) {
  var best = 0;
  var limit = Math.min(bars.length, 500);
  for (var i = 1; i < limit; i++) {
    var d = barTimeMs(bars[i]) - barTimeMs(bars[i - 1]);
    if (d > 0 && (best === 0 || d < best)) best = d;
  }
  return best > 0 ? best : MS_PER_MINUTE;
}

// Heure de la bougie en millisecondes UTC : champ documenté "time" (objet Date) ;
// un nombre (millisecondes ou secondes) et l'ancien champ "t" sont aussi acceptés.
function barTimeMs(b) {
  var x = b.time !== undefined ? b.time : b.t;
  if (x === null || x === undefined) return NaN;
  if (typeof x === 'number') return x < 1e11 ? x * 1000 : x;
  if (typeof x.getTime === 'function') return x.getTime();
  if (typeof x === 'string') return Date.parse(x);
  return +x;
}

function validateBar(b) {
  if (!isFinite(barTimeMs(b))) {
    throw new Error('ILIAN VWAP : heure des bougies (champ time) illisible.');
  }
  var names = ['o', 'h', 'l', 'c'];
  for (var k = 0; k < names.length; k++) {
    if (typeof b[names[k]] !== 'number' || !isFinite(b[names[k]])) {
      throw new Error('ILIAN VWAP : champ "' + names[k] + '" introuvable dans les bougies.');
    }
  }
}

// =============================================================================
//  Sessions (heure de New York, changements d'heure US calculés sans dépendance)
// =============================================================================

/**
 * Décalage de l'heure de New York par rapport à UTC, en minutes (-240 été, -300 hiver).
 * Règle US depuis 2007 : heure d'été du 2e dimanche de mars 02:00 locale (07:00 UTC)
 * au 1er dimanche de novembre 02:00 locale (06:00 UTC). Les changements ont lieu le
 * dimanche à 2 h, marché CME fermé : aucune bougie n'est ambiguë.
 */
function usEasternOffsetMinutes(utcMs) {
  var year = new Date(utcMs).getUTCFullYear();
  var dstStart = Date.UTC(year, 2, nthSundayOfMonth(year, 2, 2), 7, 0);
  var dstEnd = Date.UTC(year, 10, nthSundayOfMonth(year, 10, 1), 6, 0);
  return (utcMs >= dstStart && utcMs < dstEnd) ? -240 : -300;
}

function nthSundayOfMonth(year, month, nth) {
  var firstDow = new Date(Date.UTC(year, month, 1)).getUTCDay(); // 0 = dimanche
  return 1 + ((7 - firstDow) % 7) + 7 * (nth - 1);
}

/**
 * Session contenant l'instant instantUtc (ms UTC), pour une fenêtre [début ; fin[
 * exprimée en minutes depuis minuit, heure de New York (la fenêtre peut passer minuit).
 * key : identifiant de la session (change exactement à l'heure de début).
 */
function sessionOf(instantUtc, startMin, endMin) {
  var offsetMs = usEasternOffsetMinutes(instantUtc) * MS_PER_MINUTE;
  var etMs = instantUtc + offsetMs;
  var shifted = etMs - startMin * MS_PER_MINUTE;       // 00:00 = début de session
  var day = Math.floor(shifted / MS_PER_DAY);
  var minutesInto = (shifted - day * MS_PER_DAY) / MS_PER_MINUTE;
  var length = ((endMin - startMin) % 1440 + 1440) % 1440;
  if (length === 0) length = 1440;
  return {
    inSession: minutesInto < length,
    key: day,
    sessionStartUtc: day * MS_PER_DAY + startMin * MS_PER_MINUTE - offsetMs
  };
}

function parseHHMM(text, label) {
  var m = /^\s*(\d{1,2}):(\d{2})\s*$/.exec(String(text));
  if (!m || +m[1] > 23 || +m[2] > 59) {
    throw new Error('ILIAN VWAP : heure "' + text + '" invalide pour ' + label + ' (format HH:MM attendu).');
  }
  return +m[1] * 60 + +m[2];
}

// =============================================================================
//  Réglages et tracés
// =============================================================================

function opt(inputs, name) {
  if (inputs && inputs[name] !== undefined && inputs[name] !== null && inputs[name] !== '') return inputs[name];
  return DEFAULTS[name];
}

// Booléen robuste : accepte true/false ou "true"/"false" (selon la façon dont le panneau transmet la valeur).
function optBool(inputs, name) {
  var v = opt(inputs, name);
  if (typeof v === 'string') return v.toLowerCase() === 'true';
  return !!v;
}

// Nombre : accepte 1.5, "1.5" et "1,5" (robustesse ; input.float renvoie déjà un nombre).
function optNumber(inputs, name) {
  var v = opt(inputs, name);
  if (typeof v === 'string') v = v.replace(',', '.').trim();
  return v === '' ? NaN : +v;
}

function readConfig(inputs) {
  var session = String(opt(inputs, 'session')).toLowerCase();
  var start, end;
  if (session === 'rth') { start = 9 * 60 + 30; end = 16 * 60; }
  else if (session === 'custom') {
    start = parseHHMM(opt(inputs, 'customStart'), 'customStart');
    end = parseHHMM(opt(inputs, 'customEnd'), 'customEnd');
  }
  else if (session === 'globex') { start = 18 * 60; end = 17 * 60; }
  else throw new Error('ILIAN VWAP : session "' + session + '" inconnue (globex, rth ou custom).');

  var cfg = {
    sessionStartMin: start,
    sessionEndMin: end,
    priceSource: String(opt(inputs, 'priceSource')).toLowerCase(),
    m1: optNumber(inputs, 'bandMultiplier1'),
    m2: optNumber(inputs, 'bandMultiplier2'),
    m3: optNumber(inputs, 'bandMultiplier3')
  };
  if (['hlc3', 'ohlc4', 'hl2', 'close'].indexOf(cfg.priceSource) < 0) {
    throw new Error('ILIAN VWAP : priceSource "' + cfg.priceSource + '" inconnu (hlc3, ohlc4, hl2, close).');
  }
  var ms = [cfg.m1, cfg.m2, cfg.m3];
  for (var k = 0; k < 3; k++) {
    if (!(ms[k] > 0) || !isFinite(ms[k])) throw new Error('ILIAN VWAP : multiplicateur de bande ' + (k + 1) + ' invalide.');
  }
  cfg.inputs = inputs;
  return cfg;
}

function buildPlots(res, cfg) {
  var inputs = cfg.inputs;
  var hideFirst = optBool(inputs, 'hideSessionConnector');
  var hidePartial = optBool(inputs, 'hidePartialSession');

  function display(values) {
    var shown = new Array(values.length);
    for (var i = 0; i < values.length; i++) {
      var v = values[i];
      if (v === null || v === undefined) shown[i] = null;
      else if (hideFirst && res.sessionStart[i]) shown[i] = null;
      else if (hidePartial && res.partial[i]) shown[i] = null;
      else shown[i] = v;
    }
    return shown;
  }

  var specs = [
    ['showVwap', 'VWAP', res.vwap, 'vwapColor', 'vwapWidth'],
    ['showUpper1', 'VWAP +' + cfg.m1 + 'σ', res.up1, 'upper1Color', 'band1Width'],
    ['showLower1', 'VWAP -' + cfg.m1 + 'σ', res.dn1, 'lower1Color', 'band1Width'],
    ['showUpper2', 'VWAP +' + cfg.m2 + 'σ', res.up2, 'upper2Color', 'band2Width'],
    ['showLower2', 'VWAP -' + cfg.m2 + 'σ', res.dn2, 'lower2Color', 'band2Width'],
    ['showUpper3', 'VWAP +' + cfg.m3 + 'σ', res.up3, 'upper3Color', 'band3Width'],
    ['showLower3', 'VWAP -' + cfg.m3 + 'σ', res.dn3, 'lower3Color', 'band3Width']
  ];

  var plots = [];
  for (var k = 0; k < specs.length; k++) {
    var sp = specs[k];
    if (!optBool(inputs, sp[0])) continue;
    var width = optNumber(inputs, sp[4]);
    plots.push({ title: sp[1], values: display(sp[2]), color: opt(inputs, sp[3]),
      width: width > 0 ? width : DEFAULTS[sp[4]] });
  }
  return plots;
}
