// =============================================================================
//  ILIAN VWAP MEAN REVERSION PRO — Hyperprop Script
//  ÉTAPE 1 / 8 : VWAP ENGINE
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
//  Structure confirmée par le code du RSI intégré : compute(bars, inputs, hp),
//  champ b.c (clôture), retour { plots: [{ title, values, color, width }] },
//  null = pas de valeur. Le code du RSI ne déclare aucun réglage : ils sont
//  déclarés dans l'onglet "Inputs" du builder et lus ici par inputs.<nom>.
//  À CONFIRMER avec outils/diagnostic_api_hyperprop.js : noms des champs
//  o / h / l / v / t, unité et sens de l'horodatage (FIELDS, TIME_IS_BAR_OPEN).
// =============================================================================

// -----------------------------------------------------------------------------
// Réglages par défaut. Chaque réglage est lu dans "inputs" s'il est déclaré dans
// l'onglet Inputs du builder (même nom, voir README) ; sinon la valeur ci-dessous
// s'applique. Le script fonctionne donc sans aucun réglage déclaré.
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

// Champs des bougies. 'c' est confirmé ; les autres sont à confirmer.
var FIELDS = { time: 't', open: 'o', high: 'h', low: 'l', close: 'c', volume: 'v' };

// Horodatage d'une bougie = son OUVERTURE (convention des graphiques web). À confirmer.
var TIME_IS_BAR_OPEN = true;

var MS_PER_MINUTE = 60000;
var MS_PER_DAY = 86400000;

// =============================================================================
//  Point d'entrée appelé par Hyperprop
// =============================================================================
function compute(bars, inputs, hp) {
  var cfg = readConfig(inputs);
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
  var timeScale = bars[0][FIELDS.time] < 1e11 ? 1000 : 1; // secondes -> millisecondes

  // État de la session courante : moyenne et variance pondérées (algorithme de West).
  var sumW = 0, mean = 0, m2 = 0;
  var active = false, currentKey = null, partial = false;

  for (var i = 0; i < n; i++) {
    var b = bars[i];
    var t = b[FIELDS.time] * timeScale;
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
      partial = (i === 0) && firstBarOpen(bars, timeScale) > s.sessionStartUtc;
    }
    out.partial[i] = partial;

    // Ajout de l'observation (prix représentatif, volume) — West (1979).
    var w = +b[FIELDS.volume];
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
  var o = +b[FIELDS.open], h = +b[FIELDS.high], l = +b[FIELDS.low], c = +b[FIELDS.close];
  if (source === 'close') return c;
  if (source === 'hl2') return (h + l) / 2;
  if (source === 'ohlc4') return (o + h + l + c) / 4;
  return (h + l + c) / 3;
}

// Ouverture de la 1re bougie chargée (utilisée seulement pour repérer une session
// commencée avant les données). Horodatage à la clôture : on retire la durée d'une
// bougie, estimée par le plus petit écart entre bougies consécutives.
function firstBarOpen(bars, timeScale) {
  var t = bars[0][FIELDS.time] * timeScale;
  return TIME_IS_BAR_OPEN ? t : t - inferBarPeriodMs(bars, timeScale);
}

// Plus petit écart positif entre bougies consécutives (les trous de cotation sont plus grands).
function inferBarPeriodMs(bars, timeScale) {
  var best = 0;
  var limit = Math.min(bars.length, 500);
  for (var i = 1; i < limit; i++) {
    var d = (bars[i][FIELDS.time] - bars[i - 1][FIELDS.time]) * timeScale;
    if (d > 0 && (best === 0 || d < best)) best = d;
  }
  return best > 0 ? best : MS_PER_MINUTE;
}

function validateBar(b) {
  var names = ['time', 'open', 'high', 'low', 'close', 'volume'];
  for (var k = 0; k < names.length; k++) {
    var field = FIELDS[names[k]];
    if (typeof b[field] !== 'number' || !isFinite(b[field])) {
      throw new Error('ILIAN VWAP : champ "' + field + '" (' + names[k] + ') introuvable dans les bougies. '
        + 'Lancez outils/diagnostic_api_hyperprop.js et envoyez le résultat.');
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

// Nombre : accepte 1.5, "1.5" et "1,5" (le builder n'offre que input.int pour les
// nombres ; un multiplicateur décimal se déclare donc en input.string).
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
