// =============================================================================
//  ILIAN VOLUME PROFILE PRO — Hyperprop Script
//
//  Profil de volume par session et analyse des réactions du prix sur les niveaux
//  de volume :
//    - POC, VAH, VAL de la séance en cours (évolutifs) et de la séance précédente
//    - HVN / LVN (nœuds de fort / faible volume) de la séance précédente
//    - POC nus (naked POC) des séances passées, tracés jusqu'à leur premier retest
//    - réactions sur ces niveaux, rejets du Value Area, réintégrations dans la
//      valeur (règle des 80 %), zones de faible acceptation
//    - score /100 de chaque réaction, dernière alerte, statistiques de résultat
//
//  Un même code, deux indicateurs (réglage "mode") :
//    mode = 'levels' : les niveaux, à afficher SUR le graphique des prix
//    mode = 'score'  : le score des réactions, dans un PANNEAU séparé
//
//  PROFIL ESTIMÉ À PARTIR DES BOUGIES. Un script Hyperprop reçoit des bougies
//  (OHLCV), pas le volume échangé à chaque prix. Le volume de chaque bougie est
//  réparti à parts égales sur tous les ticks entre son plus bas et son plus haut.
//  C'est une approximation, d'autant meilleure que les bougies sont courtes
//  (utilisez le 1 min) ; ce n'est pas un profil construit transaction par
//  transaction.
//
//  Aucun ordre n'est passé. Les valeurs et les événements d'une bougie ne
//  dépendent que de cette bougie et des précédentes : une bougie close ne change
//  jamais. Les événements de la bougie en cours ne sont validés qu'à sa clôture.
//
//  Contrat Hyperprop Script (docs.hyperprop.com/indicators) : réglages déclarés
//  par input.* en tête de script, compute(bars, inputs, hp, chart), bougies
//  { time: Date, o, h, l, c, v? }, retour { plots, range, guides }.
//  Installation : Indicators -> My scripts -> Create script -> coller -> Overlay
//  (mode 'levels') ou Separate pane (mode 'score') -> Save & add to chart.
// =============================================================================

// -----------------------------------------------------------------------------
// Valeurs par défaut, reprises par les déclarations input.* plus bas. Aucune de
// ces valeurs n'est « optimisée » : ce sont des points de départ à vérifier avec
// les statistiques affichées par le mode 'score'.
// -----------------------------------------------------------------------------
var DEFAULTS = {
  mode: 'levels',            // 'levels' (graphique des prix) | 'score' (panneau séparé)

  // Session (heure de New York)
  session: 'globex',         // 'globex' 18:00 -> 17:00 | 'rth' 09:30 -> 16:00 | 'custom'
  customStart: '08:20',
  customEnd: '13:30',

  // Profil
  tickSize: 'auto',          // 'auto' (tick du graphique) ou valeur : 0.25 (NQ, MNQ), 0.1 (GC, MGC)
  rowTicks: 4,               // hauteur d'une ligne du profil, en ticks
  distribution: 'uniform',   // 'uniform' : volume réparti du plus bas au plus haut
                             // 'typical' : tout le volume au prix typique (H+L+C)/3
  valueAreaPct: 70,          // part du volume dans la zone de valeur
  vaMethod: 'pairs',         // 'pairs' : 2 lignes à la fois (méthode Market Profile) | 'single'
  smoothRows: 5,             // lissage du profil pour repérer HVN / LVN (impair)
  hvnMinPct: 15,             // un HVN doit atteindre ce % du plus haut nœud lissé
  lvnMaxPct: 50,             // un LVN doit descendre sous ce % du plus petit des deux nœuds voisins
  hvnCount: 3,
  lvnCount: 3,
  nakedSlots: 8,             // nombre de POC nus tracés simultanément
  nakedTouchTicks: 0,        // un POC nu est « retesté » quand le prix passe à moins de N ticks

  // Affichage (mode 'levels')
  showDevPoc: true, showDevVa: true,
  showPrevPoc: true, showPrevVa: true,
  showHvn: true, showLvn: true, showNaked: true,
  showInfo: true,            // ligne de texte dans la légende (POC nus, dernier événement)
  hideSessionConnector: true,
  hidePartialSession: true,

  // Analyse des réactions (distances en multiples de l'ATR, valable NQ comme GC)
  atrLength: 20,             // ATR = moyenne simple du vrai range des N bougies précédentes
  touchAtr: 0.15,            // tolérance de contact avec un niveau
  reactAtr: 0.6,             // clôture à au moins cette distance du niveau = réaction confirmée
  breakAtr: 0.4,             // clôture au-delà du niveau de cette distance = niveau cassé
  confirmBars: 3,            // la réaction doit être confirmée en N bougies (contact inclus)
  cooldownBars: 15,          // pas de nouvel événement sur le même niveau et le même sens avant N bougies
  confluenceAtr: 0.5,        // autres niveaux à moins de cette distance = confluence
  volLookback: 20,           // volume moyen des N bougies précédentes
  volRatioMax: 2,            // volume = 2 x la moyenne -> note volume maximale
  minOutsideBars: 5,         // réintégration : N clôtures hors de la valeur (ou ouverture hors valeur)
  acceptBars: 3,             // réintégration acceptée après N clôtures consécutives dans la valeur

  // Alertes (affichées dans la légende : Hyperprop ne permet pas d'alertes de script)
  alertThreshold: 70,
  alertReactions: true, alertValueArea: true, alertReentry: true, alertLowAcceptance: false,
  showProvisional: false,    // afficher les événements de la bougie en cours (non validés)
  maxBars: 0,                // 0 = toutes les bougies ; sinon seulement les N dernières (secours si trop lent)

  // Statistiques : objectif +X ATR avant stop -Y ATR, dans les N bougies suivantes
  evalBars: 30, evalTargetAtr: 2, evalStopAtr: 1,

  // Couleurs et épaisseurs
  devPocColor: '#FB7185', devVaColor: '#93C5FD', devWidth: 1,
  pocColor: '#E11D48', pocWidth: 2,
  vaColor: '#3B82F6', vaWidth: 1,
  hvnColor: '#A78BFA', lvnColor: '#94A3B8', nodeWidth: 1,
  nakedColor: '#FACC15', nakedWidth: 1,
  bullColor: '#22C55E', bearColor: '#EF4444', lowAcceptColor: '#94A3B8', scoreWidth: 2,
  infoColor: '#E5E7EB'
};

// Force relative des niveaux (note « niveau » du score). Points de départ, à vérifier.
var LEVEL_WEIGHTS = { npoc: 1.0, ppoc: 0.9, vah: 0.8, val: 0.8, hvn: 0.65, lvn: 0.5 };
// Poids des composantes du score (total libre : le score est ramené sur 100).
var REACTION_WEIGHTS = { level: 30, confluence: 20, rejection: 20, volume: 15, speed: 15 };
var REENTRY_WEIGHTS = { openOutside: 35, timeOutside: 15, volume: 20, room: 30 };

// -----------------------------------------------------------------------------
// Réglages : le panneau de réglages Hyperprop est généré par ces déclarations
// (une déclaration input.* par réglage, au niveau supérieur du script).
// -----------------------------------------------------------------------------
const IN_MODE = input.select('Mode', DEFAULTS.mode, [{ value: 'levels', label: 'Niveaux sur le graphique (Overlay)' }, { value: 'score', label: 'Score des réactions (Separate pane)' }]);
const IN_SESSION = input.select('Session', DEFAULTS.session, [{ value: 'globex', label: 'CME Globex : 18:00 -> 17:00 New York' }, { value: 'rth', label: 'RTH : 09:30 -> 16:00 New York' }, { value: 'custom', label: 'Fenêtre libre (heures ci-dessous)' }]);
const IN_CUSTOM_START = input.string('Début de la fenêtre libre (HH:MM New York)', DEFAULTS.customStart);
const IN_CUSTOM_END = input.string('Fin de la fenêtre libre (HH:MM New York)', DEFAULTS.customEnd);
const IN_TICK_SIZE = input.string('Taille du tick (auto = celle du graphique)', DEFAULTS.tickSize);
const IN_ROW_TICKS = input.int('Profil · Hauteur d’une ligne (ticks)', DEFAULTS.rowTicks, { key: 'rowTicks', min: 1, max: 1000, step: 1 });
const IN_DISTRIBUTION = input.select('Profil · Répartition du volume', DEFAULTS.distribution, [{ value: 'uniform', label: 'Uniforme du plus bas au plus haut' }, { value: 'typical', label: 'Tout au prix typique' }]);
const IN_VALUE_AREA_PCT = input.float('Profil · Value Area (% du volume)', DEFAULTS.valueAreaPct, { key: 'valueAreaPct', min: 1, max: 100, step: 1 });
const IN_VA_METHOD = input.select('Profil · Méthode du Value Area', DEFAULTS.vaMethod, [{ value: 'pairs', label: 'Deux lignes à la fois (Market Profile)' }, { value: 'single', label: 'Ligne par ligne' }]);
const IN_SMOOTH_ROWS = input.int('Profil · Lissage HVN / LVN (lignes, impair)', DEFAULTS.smoothRows, { key: 'smoothRows', min: 1, max: 51, step: 2 });
const IN_HVN_MIN_PCT = input.float('Profil · HVN minimum (% du plus haut nœud)', DEFAULTS.hvnMinPct, { key: 'hvnMinPct', min: 0, max: 100, step: 1 });
const IN_LVN_MAX_PCT = input.float('Profil · LVN maximum (% du plus petit voisin)', DEFAULTS.lvnMaxPct, { key: 'lvnMaxPct', min: 1, max: 99, step: 1 });
const IN_HVN_COUNT = input.int('Profil · Nombre de HVN', DEFAULTS.hvnCount, { key: 'hvnCount', min: 0, max: 10, step: 1 });
const IN_LVN_COUNT = input.int('Profil · Nombre de LVN', DEFAULTS.lvnCount, { key: 'lvnCount', min: 0, max: 10, step: 1 });
const IN_NAKED_SLOTS = input.int('POC nus · Nombre tracé', DEFAULTS.nakedSlots, { key: 'nakedSlots', min: 0, max: 20, step: 1 });
const IN_NAKED_TOUCH_TICKS = input.int('POC nus · Retest à moins de (ticks)', DEFAULTS.nakedTouchTicks, { key: 'nakedTouchTicks', min: 0, max: 1000, step: 1 });
const IN_SHOW_DEV_POC = input.bool('Afficher le POC de la séance', DEFAULTS.showDevPoc);
const IN_SHOW_DEV_VA = input.bool('Afficher VAH et VAL de la séance', DEFAULTS.showDevVa);
const IN_SHOW_PREV_POC = input.bool('Afficher le POC précédent', DEFAULTS.showPrevPoc);
const IN_SHOW_PREV_VA = input.bool('Afficher VAH et VAL précédents', DEFAULTS.showPrevVa);
const IN_SHOW_HVN = input.bool('Afficher les HVN', DEFAULTS.showHvn);
const IN_SHOW_LVN = input.bool('Afficher les LVN', DEFAULTS.showLvn);
const IN_SHOW_NAKED = input.bool('Afficher les POC nus', DEFAULTS.showNaked);
const IN_SHOW_INFO = input.bool('Afficher la ligne d’information', DEFAULTS.showInfo);
const IN_HIDE_SESSION_CONNECTOR = input.bool('Couper les lignes entre deux sessions', DEFAULTS.hideSessionConnector);
const IN_HIDE_PARTIAL_SESSION = input.bool('Masquer la session incomplète du début', DEFAULTS.hidePartialSession);
const IN_ATR_LENGTH = input.int('Réactions · Période ATR', DEFAULTS.atrLength, { key: 'atrLength', min: 1, max: 500, step: 1 });
const IN_TOUCH_ATR = input.float('Réactions · Contact (multiple de l’ATR)', DEFAULTS.touchAtr, { key: 'touchAtr', min: 0, max: 10, step: 0.05 });
const IN_REACT_ATR = input.float('Réactions · Réaction confirmée (multiple de l’ATR)', DEFAULTS.reactAtr, { key: 'reactAtr', min: 0.01, max: 20, step: 0.05 });
const IN_BREAK_ATR = input.float('Réactions · Niveau cassé (multiple de l’ATR)', DEFAULTS.breakAtr, { key: 'breakAtr', min: 0.01, max: 20, step: 0.05 });
const IN_CONFIRM_BARS = input.int('Réactions · Bougies pour confirmer', DEFAULTS.confirmBars, { key: 'confirmBars', min: 1, max: 50, step: 1 });
const IN_COOLDOWN_BARS = input.int('Réactions · Pause sur un même niveau (bougies)', DEFAULTS.cooldownBars, { key: 'cooldownBars', min: 0, max: 1000, step: 1 });
const IN_CONFLUENCE_ATR = input.float('Réactions · Confluence (multiple de l’ATR)', DEFAULTS.confluenceAtr, { key: 'confluenceAtr', min: 0, max: 20, step: 0.05 });
const IN_VOL_LOOKBACK = input.int('Réactions · Moyenne de volume (bougies)', DEFAULTS.volLookback, { key: 'volLookback', min: 1, max: 500, step: 1 });
const IN_VOL_RATIO_MAX = input.float('Réactions · Volume pour la note maximale (multiple)', DEFAULTS.volRatioMax, { key: 'volRatioMax', min: 1.01, max: 100, step: 0.1 });
const IN_MIN_OUTSIDE_BARS = input.int('Réintégration · Clôtures hors valeur minimum', DEFAULTS.minOutsideBars, { key: 'minOutsideBars', min: 1, max: 500, step: 1 });
const IN_ACCEPT_BARS = input.int('Réintégration · Clôtures dans la valeur pour accepter', DEFAULTS.acceptBars, { key: 'acceptBars', min: 1, max: 100, step: 1 });
const IN_ALERT_THRESHOLD = input.float('Alertes · Score minimum', DEFAULTS.alertThreshold, { key: 'alertThreshold', min: 0, max: 100, step: 1 });
const IN_ALERT_REACTIONS = input.bool('Alertes · Réactions sur niveaux', DEFAULTS.alertReactions);
const IN_ALERT_VALUE_AREA = input.bool('Alertes · Rejets du Value Area', DEFAULTS.alertValueArea);
const IN_ALERT_REENTRY = input.bool('Alertes · Réintégrations dans la valeur', DEFAULTS.alertReentry);
const IN_ALERT_LOW_ACCEPTANCE = input.bool('Alertes · Zones de faible acceptation', DEFAULTS.alertLowAcceptance);
const IN_SHOW_PROVISIONAL = input.bool('Afficher les événements de la bougie en cours', DEFAULTS.showProvisional);
const IN_MAX_BARS = input.int('Secours · Analyser seulement les N dernières bougies (0 = toutes)', DEFAULTS.maxBars, { key: 'maxBars', min: 0, max: 10000000, step: 100 });
const IN_EVAL_BARS = input.int('Stats · Bougies évaluées après un événement', DEFAULTS.evalBars, { key: 'evalBars', min: 1, max: 1000, step: 1 });
const IN_EVAL_TARGET_ATR = input.float('Stats · Objectif (multiple de l’ATR)', DEFAULTS.evalTargetAtr, { key: 'evalTargetAtr', min: 0.01, max: 50, step: 0.1 });
const IN_EVAL_STOP_ATR = input.float('Stats · Stop (multiple de l’ATR)', DEFAULTS.evalStopAtr, { key: 'evalStopAtr', min: 0.01, max: 50, step: 0.1 });
const IN_DEV_POC_COLOR = input.color('Couleur du POC de la séance', DEFAULTS.devPocColor);
const IN_DEV_VA_COLOR = input.color('Couleur de VAH et VAL de la séance', DEFAULTS.devVaColor);
const IN_DEV_WIDTH = input.int('Épaisseur des niveaux de la séance', DEFAULTS.devWidth, { key: 'devWidth', min: 1, max: 8, step: 1 });
const IN_POC_COLOR = input.color('Couleur du POC précédent', DEFAULTS.pocColor);
const IN_POC_WIDTH = input.int('Épaisseur du POC précédent', DEFAULTS.pocWidth, { key: 'pocWidth', min: 1, max: 8, step: 1 });
const IN_VA_COLOR = input.color('Couleur de VAH et VAL précédents', DEFAULTS.vaColor);
const IN_VA_WIDTH = input.int('Épaisseur de VAH et VAL précédents', DEFAULTS.vaWidth, { key: 'vaWidth', min: 1, max: 8, step: 1 });
const IN_HVN_COLOR = input.color('Couleur des HVN', DEFAULTS.hvnColor);
const IN_LVN_COLOR = input.color('Couleur des LVN', DEFAULTS.lvnColor);
const IN_NODE_WIDTH = input.int('Épaisseur des HVN et LVN', DEFAULTS.nodeWidth, { key: 'nodeWidth', min: 1, max: 8, step: 1 });
const IN_NAKED_COLOR = input.color('Couleur des POC nus', DEFAULTS.nakedColor);
const IN_NAKED_WIDTH = input.int('Épaisseur des POC nus', DEFAULTS.nakedWidth, { key: 'nakedWidth', min: 1, max: 8, step: 1 });
const IN_BULL_COLOR = input.color('Couleur des réactions haussières', DEFAULTS.bullColor);
const IN_BEAR_COLOR = input.color('Couleur des réactions baissières', DEFAULTS.bearColor);
const IN_LOW_ACCEPT_COLOR = input.color('Couleur de la faible acceptation', DEFAULTS.lowAcceptColor);
const IN_SCORE_WIDTH = input.int('Épaisseur des scores', DEFAULTS.scoreWidth, { key: 'scoreWidth', min: 1, max: 8, step: 1 });
const IN_INFO_COLOR = input.color('Couleur de la ligne d’information', DEFAULTS.infoColor);

// Réglages en vigueur, sous les noms internes du moteur.
function currentSettings() {
  return {
    mode: IN_MODE,
    session: IN_SESSION,
    customStart: IN_CUSTOM_START,
    customEnd: IN_CUSTOM_END,
    tickSize: IN_TICK_SIZE,
    rowTicks: IN_ROW_TICKS,
    distribution: IN_DISTRIBUTION,
    valueAreaPct: IN_VALUE_AREA_PCT,
    vaMethod: IN_VA_METHOD,
    smoothRows: IN_SMOOTH_ROWS,
    hvnMinPct: IN_HVN_MIN_PCT,
    lvnMaxPct: IN_LVN_MAX_PCT,
    hvnCount: IN_HVN_COUNT,
    lvnCount: IN_LVN_COUNT,
    nakedSlots: IN_NAKED_SLOTS,
    nakedTouchTicks: IN_NAKED_TOUCH_TICKS,
    showDevPoc: IN_SHOW_DEV_POC,
    showDevVa: IN_SHOW_DEV_VA,
    showPrevPoc: IN_SHOW_PREV_POC,
    showPrevVa: IN_SHOW_PREV_VA,
    showHvn: IN_SHOW_HVN,
    showLvn: IN_SHOW_LVN,
    showNaked: IN_SHOW_NAKED,
    showInfo: IN_SHOW_INFO,
    hideSessionConnector: IN_HIDE_SESSION_CONNECTOR,
    hidePartialSession: IN_HIDE_PARTIAL_SESSION,
    atrLength: IN_ATR_LENGTH,
    touchAtr: IN_TOUCH_ATR,
    reactAtr: IN_REACT_ATR,
    breakAtr: IN_BREAK_ATR,
    confirmBars: IN_CONFIRM_BARS,
    cooldownBars: IN_COOLDOWN_BARS,
    confluenceAtr: IN_CONFLUENCE_ATR,
    volLookback: IN_VOL_LOOKBACK,
    volRatioMax: IN_VOL_RATIO_MAX,
    minOutsideBars: IN_MIN_OUTSIDE_BARS,
    acceptBars: IN_ACCEPT_BARS,
    alertThreshold: IN_ALERT_THRESHOLD,
    alertReactions: IN_ALERT_REACTIONS,
    alertValueArea: IN_ALERT_VALUE_AREA,
    alertReentry: IN_ALERT_REENTRY,
    alertLowAcceptance: IN_ALERT_LOW_ACCEPTANCE,
    showProvisional: IN_SHOW_PROVISIONAL,
    maxBars: IN_MAX_BARS,
    evalBars: IN_EVAL_BARS,
    evalTargetAtr: IN_EVAL_TARGET_ATR,
    evalStopAtr: IN_EVAL_STOP_ATR,
    devPocColor: IN_DEV_POC_COLOR,
    devVaColor: IN_DEV_VA_COLOR,
    devWidth: IN_DEV_WIDTH,
    pocColor: IN_POC_COLOR,
    pocWidth: IN_POC_WIDTH,
    vaColor: IN_VA_COLOR,
    vaWidth: IN_VA_WIDTH,
    hvnColor: IN_HVN_COLOR,
    lvnColor: IN_LVN_COLOR,
    nodeWidth: IN_NODE_WIDTH,
    nakedColor: IN_NAKED_COLOR,
    nakedWidth: IN_NAKED_WIDTH,
    bullColor: IN_BULL_COLOR,
    bearColor: IN_BEAR_COLOR,
    lowAcceptColor: IN_LOW_ACCEPT_COLOR,
    scoreWidth: IN_SCORE_WIDTH,
    infoColor: IN_INFO_COLOR
  };
}

// Champs des bougies documentés par Hyperprop (l'heure est lue par barTimeMs).
var FIELDS = { open: 'o', high: 'h', low: 'l', close: 'c', volume: 'v' };
// Horodatage d'une bougie = son OUVERTURE (bars[i].time).
var TIME_IS_BAR_OPEN = true;

var MS_PER_MINUTE = 60000;
var MS_PER_DAY = 86400000;
var NONE = [];
var LEVEL_NAMES = { npoc: 'POC nu', ppoc: 'POC précédent', vah: 'VAH précédent', val: 'VAL précédent', hvn: 'HVN', lvn: 'LVN' };

// =============================================================================
//  Point d'entrée appelé par Hyperprop
// =============================================================================
function compute(bars, inputs, hp, chart) {
  return computeWithSettings(bars, currentSettings(), chart || (hp && hp.chart) || null);
}

function computeWithSettings(bars, settings, chart) {
  // Tick 'auto' : celui du graphique (chart.tickSize) s'il est connu, sinon déduit des prix.
  if (chart && +chart.tickSize > 0 && String(settings.tickSize).toLowerCase() === 'auto') {
    settings = Object.assign({}, settings, { tickSize: +chart.tickSize });
  }
  var cfg = readConfig(settings);
  // Secours si le calcul est trop lent : n'analyser que les maxBars dernières bougies.
  var start = (cfg.maxBars > 0 && bars && bars.length > cfg.maxBars) ? bars.length - cfg.maxBars : 0;
  var res = analyze(start ? bars.slice(start) : bars, cfg);
  var out = cfg.mode === 'score' ? buildScoreOutput(res, cfg) : { plots: buildLevelPlots(res, cfg) };
  if (start) {
    for (var k = 0; k < out.plots.length; k++) out.plots[k].values = nulls(start).concat(out.plots[k].values);
  }
  return out;
}

// =============================================================================
//  Profil de volume
// =============================================================================

// Volumes par ligne de prix. Ligne r = ticks [r*rowTicks ; r*rowTicks + rowTicks - 1].
function Profile() {
  this.off = 0;
  this.vol = null;
  this.minRow = 0;
  this.maxRow = -1;   // profil vide tant que maxRow < minRow
  this.total = 0;
  this.maxVol = 0;    // plus fort volume d'une ligne
  this.poc = null;    // dernier POC calculé (pour le calcul rapide bougie par bougie)
}

Profile.prototype.ensure = function (r0, r1) {
  if (this.vol === null) {
    this.off = r0 - 32;
    this.vol = zeros(r1 - r0 + 65);
    return;
  }
  if (r0 < this.off) {
    var add = (this.off - r0) + 64;
    this.vol = zeros(add).concat(this.vol);
    this.off -= add;
  }
  if (r1 - this.off >= this.vol.length) {
    this.vol = this.vol.concat(zeros((r1 - this.off) - this.vol.length + 65));
  }
};

Profile.prototype.add = function (row, v) {
  var x = (this.vol[row - this.off] += v);
  if (x > this.maxVol) this.maxVol = x;
  this.total += v;
  if (this.maxRow < this.minRow) { this.minRow = row; this.maxRow = row; }
  else {
    if (row < this.minRow) this.minRow = row;
    if (row > this.maxRow) this.maxRow = row;
  }
};

Profile.prototype.get = function (row) {
  if (this.maxRow < this.minRow || row < this.minRow || row > this.maxRow) return 0;
  return this.vol[row - this.off];
};

function zeros(n) {
  var a = new Array(n);
  for (var i = 0; i < n; i++) a[i] = 0;
  return a;
}

/**
 * Ajoute une bougie au profil. Répartition 'uniform' : la bougie a pu traiter à
 * chacun des ticks de son plus bas à son plus haut ; chacun reçoit la même part
 * du volume. Répartition 'typical' : tout le volume sur le tick du prix typique.
 */
function addBarToProfile(prof, b, geo, distribution) {
  var v = +b[FIELDS.volume];
  if (!(v > 0) || !isFinite(v)) return null;
  var rt = geo.rt;
  if (distribution === 'typical') {
    var p = (+b[FIELDS.high] + +b[FIELDS.low] + +b[FIELDS.close]) / 3;
    var row = Math.floor(Math.round(p / geo.tick) / rt);
    prof.ensure(row, row);
    prof.add(row, v);
    return [row, row];
  }
  var jL = Math.round(+b[FIELDS.low] / geo.tick);
  var jH = Math.round(+b[FIELDS.high] / geo.tick);
  if (jH < jL) { var tmp = jL; jL = jH; jH = tmp; }
  var nt = jH - jL + 1;
  var r0 = Math.floor(jL / rt), r1 = Math.floor(jH / rt);
  if (r1 - r0 > 100000) {
    throw new Error('ILIAN VP : bougie de ' + nt + ' ticks. Taille du tick incorrecte ? Renseignez tickSize.');
  }
  prof.ensure(r0, r1);
  for (var r = r0; r <= r1; r++) {
    var a = r * rt, z = a + rt - 1;
    var cnt = Math.min(jH, z) - Math.max(jL, a) + 1;
    prof.add(r, v * cnt / nt);
  }
  return [r0, r1];
}

/**
 * POC après ajout d'une bougie, identique à pocRow(prof) mais sans tout relire
 * quand le résultat est certain : étendue du profil inchangée et, soit une ligne
 * touchée dépasse nettement toutes les autres, soit aucune ligne touchée
 * n'approche le maximum précédent. Sinon : relecture complète.
 */
function devPocRow(prof, touched, minBefore, maxBefore, maxVolBefore) {
  var REL = 1e-6;
  if (touched === null && prof.poc !== null) return prof.poc;
  if (prof.poc === null || touched === null || prof.minRow !== minBefore || prof.maxRow !== maxBefore) {
    return (prof.poc = pocRow(prof));
  }
  var top = -1, topV = -1, second = -1;
  for (var r = touched[0]; r <= touched[1]; r++) {
    var v = prof.vol[r - prof.off];
    if (v > topV) { second = topV; topV = v; top = r; }
    else if (v > second) second = v;
  }
  if (topV > maxVolBefore * (1 + REL) && second < topV * (1 - REL)) return (prof.poc = top);
  if (topV < maxVolBefore * (1 - REL) && (prof.poc < touched[0] || prof.poc > touched[1])) return prof.poc;
  return (prof.poc = pocRow(prof));
}

/**
 * POC = ligne de plus fort volume. Égalité : la ligne la plus proche du centre
 * du profil ; égalité de distance : la plus basse. (Ne dépend que du profil.)
 */
function pocRow(prof) {
  if (prof.total <= 0) return null;
  var center = (prof.minRow + prof.maxRow) / 2;
  var bestRow = prof.minRow, best = prof.get(bestRow);
  for (var r = prof.minRow + 1; r <= prof.maxRow; r++) {
    var v = prof.vol[r - prof.off];
    var tol = 1e-9 * Math.max(v, best);
    if (v > best + tol) { best = v; bestRow = r; }
    else if (v >= best - tol && Math.abs(r - center) < Math.abs(bestRow - center)) {
      bestRow = r;
      if (v > best) best = v;
    }
  }
  return bestRow;
}

/**
 * Zone de valeur : on part du POC et on ajoute, du côté le plus chargé, la ou
 * les lignes suivantes ('pairs' : 2 lignes comparées à 2 lignes ; 'single' : 1 à 1),
 * jusqu'à contenir valueAreaPct % du volume. Égalité : les deux côtés.
 */
function valueArea(prof, poc, pct, method) {
  var step = method === 'single' ? 1 : 2;
  var lo = prof.minRow, hi = prof.maxRow;
  var target = prof.total * pct / 100;
  var eps = 1e-9 * prof.total;
  var acc = prof.get(poc);
  var up = poc + 1, dn = poc - 1;
  while (acc < target - eps) {
    var upAv = up <= hi, dnAv = dn >= lo;
    if (!upAv && !dnAv) break;
    var upV = 0, dnV = 0;
    for (var k = 0; k < step; k++) {
      if (up + k <= hi) upV += prof.get(up + k);
      if (dn - k >= lo) dnV += prof.get(dn - k);
    }
    var takeUp = false, takeDn = false;
    if (upAv && dnAv) {
      var tol = 1e-9 * Math.max(upV, dnV);
      if (Math.abs(upV - dnV) <= tol) { takeUp = true; takeDn = true; }
      else if (upV > dnV) takeUp = true;
      else takeDn = true;
    } else if (upAv) takeUp = true;
    else takeDn = true;
    if (takeUp) { acc += upV; up += step; }
    if (takeDn) { acc += dnV; dn -= step; }
  }
  return { vahRow: Math.min(up - 1, hi), valRow: Math.max(dn + 1, lo) };
}

/**
 * HVN / LVN. Profil lissé (moyenne mobile centrée de smoothRows lignes).
 * Nœuds = sommets locaux >= hvnMinPct % du plus haut sommet. Deux nœuds voisins
 * séparés par un creux peu marqué (creux > lvnMaxPct % du plus petit des deux)
 * forment un seul nœud (on garde le plus haut). Les creux qui restent entre deux
 * nœuds sont les LVN ; leur zone = lignes contiguës sous ce même seuil.
 * Le nœud qui contient le POC n'est pas repris dans les HVN (le POC est tracé à part).
 */
function volumeNodes(prof, poc, cfg) {
  var out = { hvn: [], lvn: [] };
  if (prof.total <= 0) return out;
  var lo = prof.minRow, m = prof.maxRow - lo + 1;
  var h = Math.floor(cfg.smoothRows / 2);
  var pre = new Array(m + 1);
  pre[0] = 0;
  for (var k = 0; k < m; k++) pre[k + 1] = pre[k] + prof.get(lo + k);
  var s = new Array(m), smax = 0;
  for (k = 0; k < m; k++) {
    var a = Math.max(0, k - h), z = Math.min(m - 1, k + h);
    s[k] = (pre[z + 1] - pre[a]) / (z - a + 1);
    if (s[k] > smax) smax = s[k];
  }
  var peaks = [];
  for (k = 0; k < m; k++) {
    var left = k === 0 ? -1 : s[k - 1];
    var right = k === m - 1 ? -1 : s[k + 1];
    if (s[k] > left && s[k] >= right && s[k] >= cfg.hvnMinPct / 100 * smax) peaks.push(k);
  }
  var ratio = cfg.lvnMaxPct / 100;
  var merged = true;
  while (merged && peaks.length > 1) {
    merged = false;
    for (var p = 0; p < peaks.length - 1; p++) {
      var pa = peaks[p], pb = peaks[p + 1];
      var v = valleyBetween(s, pa, pb);
      if (v < 0 || s[v] > ratio * Math.min(s[pa], s[pb])) {
        peaks.splice(s[pa] >= s[pb] ? p + 1 : p, 1);
        merged = true;
        break;
      }
    }
  }
  // Nœud du POC : le sommet le plus proche du POC.
  var pocK = poc - lo, pocPeak = -1;
  for (p = 0; p < peaks.length; p++) {
    if (pocPeak < 0 || Math.abs(peaks[p] - pocK) < Math.abs(pocPeak - pocK)) pocPeak = peaks[p];
  }
  for (p = 0; p < peaks.length; p++) {
    if (peaks[p] === pocPeak) continue;
    out.hvn.push({ row: lo + peaks[p], strength: s[peaks[p]] / smax });
  }
  out.hvn.sort(function (x, y) { return y.strength - x.strength || x.row - y.row; });
  for (p = 0; p < peaks.length - 1; p++) {
    pa = peaks[p]; pb = peaks[p + 1];
    v = valleyBetween(s, pa, pb);
    var thr = ratio * Math.min(s[pa], s[pb]);
    var zl = v, zh = v;
    while (zl - 1 > pa && s[zl - 1] <= thr) zl--;
    while (zh + 1 < pb && s[zh + 1] <= thr) zh++;
    out.lvn.push({ row: lo + v, depth: s[v] / Math.min(s[pa], s[pb]), loRow: lo + zl, hiRow: lo + zh });
  }
  out.lvn.sort(function (x, y) { return x.depth - y.depth || x.row - y.row; });
  return out;
}

// Indice du plus bas strictement entre a et b (le premier en cas d'égalité), -1 si aucun.
function valleyBetween(s, a, b) {
  var best = -1;
  for (var k = a + 1; k < b; k++) if (best < 0 || s[k] < s[best]) best = k;
  return best;
}

// Prix d'un indice de tick, arrondi pour éviter les 2650.1000000000004.
function px(j, geo) { return Math.round(j * geo.tick * 1e8) / 1e8; }
function rowLow(r, geo) { return px(r * geo.rt, geo); }
function rowHigh(r, geo) { return px(r * geo.rt + geo.rt - 1, geo); }
function rowCenter(r, geo) { return px(r * geo.rt + (geo.rt - 1) / 2, geo); }

/** Plus petit écart entre deux prix distincts des 3 000 premières bougies. */
function detectTickSize(bars) {
  var limit = Math.min(bars.length, 3000), vals = [];
  var f = [FIELDS.open, FIELDS.high, FIELDS.low, FIELDS.close];
  for (var i = 0; i < limit; i++) {
    for (var k = 0; k < 4; k++) {
      var x = +bars[i][f[k]];
      if (isFinite(x)) vals.push(Math.round(x * 1e6));
    }
  }
  vals.sort(function (a, b) { return a - b; });
  var best = 0;
  for (i = 1; i < vals.length; i++) {
    var d = vals[i] - vals[i - 1];
    if (d > 0 && (best === 0 || d < best)) best = d;
  }
  if (best === 0) {
    throw new Error('ILIAN VP : taille du tick impossible à déterminer. Renseignez tickSize (0.25 NQ, 0.1 GC).');
  }
  return best / 1e6;
}

// =============================================================================
//  Analyse complète (une passe, bougie par bougie, sans regarder le futur)
// =============================================================================

function analyze(bars, cfg) {
  if (!bars || typeof bars.length !== 'number') {
    throw new Error('ILIAN VP : "bars" n\'est pas une liste de bougies.');
  }
  var n = bars.length;
  var nd = cfg.needDev ? n : 0, nl = cfg.mode === 'levels' ? n : 0;   // séries utiles au mode choisi
  var res = {
    n: n, tick: null, timeScale: 1,
    devPoc: nulls(nd), devVah: nulls(nd), devVal: nulls(nd),
    prevPoc: nulls(nl), prevVah: nulls(nl), prevVal: nulls(nl),
    hvn: matrix(cfg.hvnCount, nl), lvn: matrix(cfg.lvnCount, nl), naked: matrix(cfg.nakedSlots, nl),
    sessionStart: falses(n), partial: falses(n), inSession: falses(n),
    levelsChanged: falses(n), inLowAccept: falses(n),
    events: [], sessions: [], nakedAll: [], slots: [], lastClose: null, barTimes: new Array(n)
  };
  if (n === 0) return res;

  validateBar(bars[0]);
  if (!hasVolumeField(bars)) {
    throw new Error('ILIAN VP : les bougies ne contiennent pas de volume (champ v) : profil de volume impossible sur ce symbole.');
  }
  var timeScale = 1;   // barTimeMs renvoie déjà des millisecondes
  var tick = cfg.tickSize > 0 ? cfg.tickSize : detectTickSize(bars);
  var geo = { tick: tick, rt: cfg.rowTicks };
  res.tick = tick;
  res.timeScale = timeScale;
  res.geo = geo;

  var prof = null, active = false, curKey = null, partial = false, sessLast = -1;
  var prev = null;
  var nakedAll = res.nakedAll;
  var slots = [];
  for (var q = 0; q < cfg.nakedSlots; q++) slots.push(null);
  res.slots = slots;
  var atrWin = new RingSum(cfg.atrLength), volWin = new RingSum(cfg.volLookback);
  var rx = { states: {}, order: [], lastEvent: {} };
  var nakedActive = [];          // POC nus non retestés
  var levels = [], levelsDirty = true;
  var rs = newReentryState(0);
  var prevClose = null;
  var nakedTol = cfg.nakedTouchTicks * tick;

  for (var i = 0; i < n; i++) {
    var b = bars[i];
    var t = barTimeMs(b);
    res.barTimes[i] = t;
    var inst = TIME_IS_BAR_OPEN ? t : t - 1;   // instant situé dans la bougie
    var s = sessionOf(inst, cfg.sessionStartMin, cfg.sessionEndMin);
    var o = +b[FIELDS.open], h = +b[FIELDS.high], l = +b[FIELDS.low], c = +b[FIELDS.close], v = +b[FIELDS.volume];
    if (!(v > 0) || !isFinite(v)) v = 0;   // volume absent ou nul sur cette bougie
    if (h < l) { var sw = h; h = l; l = sw; }
    res.inSession[i] = s.inSession;

    // 1. Fin de la séance en cours (connue grâce aux bougies précédentes seulement).
    if (active && (!s.inSession || s.key !== curKey)) {
      if (!partial && prof.total > 0) {
        prev = finalizeSession(prof, curKey, sessLast, bars, timeScale, cfg, geo);
        res.sessions.push(prev);
        var entry = { price: prev.poc, key: prev.key, label: prev.label, created: i,
          testedBar: null, slot: -1, evicted: false,
          level: { id: 'npoc@' + prev.key, type: 'npoc', price: prev.poc, label: prev.label } };
        nakedAll.push(entry);
        nakedActive.push(entry);
        res.levelsChanged[i] = true;
        levelsDirty = true;
      }
      active = false;
    }

    // 2. Début d'une nouvelle séance.
    if (s.inSession && !active) {
      prof = new Profile();
      active = true;
      curKey = s.key;
      partial = (i === 0) && firstBarOpen(bars, timeScale) > s.sessionStartUtc;
      res.sessionStart[i] = true;
      var openSide = 0;
      if (prev) openSide = o > prev.vah ? 1 : (o < prev.val ? -1 : 0);
      rs = newReentryState(openSide);
    }
    res.partial[i] = active && partial;

    // 3. Niveaux de référence connus avant cette bougie.
    var atr = atrWin.count >= cfg.atrLength ? atrWin.sum / atrWin.count : null;
    var volAvg = volWin.count >= cfg.volLookback ? volWin.sum / volWin.count : null;
    if (levelsDirty) { levels = referenceLevels(prev, nakedActive); levelsDirty = false; }

    // 4. Événements de la bougie i.
    if (prevClose !== null && atr !== null && atr > 0) {
      reactionStep(i, bars, o, h, l, c, prevClose, levels, atr, volAvg, rx, cfg, res);
      if (active && prev) reentryStep(i, o, h, l, c, v, prev, rs, atr, volAvg, cfg, res);
    }
    if (prev && prev.lvn.length) {
      var inside = false, zone = null;
      for (var z = 0; z < prev.lvn.length; z++) {
        if (c >= prev.lvn[z].lo && c <= prev.lvn[z].hi) { inside = true; zone = prev.lvn[z]; break; }
      }
      res.inLowAccept[i] = inside;
      if (inside && i > 0 && !res.inLowAccept[i - 1] && prevClose !== null) {
        res.events.push({ bar: i, kind: 'lowAcceptance', category: 'lowAcceptance', type: 'lvn',
          price: zone.price, dir: c >= prevClose ? 1 : -1, score: null, atr: atr,
          label: 'Entrée en zone de faible acceptation ' + fmt(zone.lo) + ' – ' + fmt(zone.hi) });
      }
    }

    // 5. Retest des POC nus par la bougie i.
    var testedNow = NONE;
    for (q = nakedActive.length - 1; q >= 0; q--) {
      var e = nakedActive[q];
      if (l - nakedTol <= e.price && h + nakedTol >= e.price) {
        e.testedBar = i;
        if (testedNow === NONE) testedNow = [];
        testedNow.push(e);
        nakedActive.splice(q, 1);
        levelsDirty = true;
      }
    }

    // 6. Profil de la séance en cours, valeurs évolutives (bougie i incluse).
    if (active) {
      var r0 = prof.minRow, r1 = prof.maxRow, maxBefore = prof.maxVol;
      var touched = addBarToProfile(prof, b, geo, cfg.distribution);
      sessLast = i;
      if (cfg.needDev && prof.total > 0) {
        var pr = devPocRow(prof, touched, r0, r1, maxBefore);
        var va = valueArea(prof, pr, cfg.valueAreaPct, cfg.vaMethod);
        res.devPoc[i] = rowCenter(pr, geo);
        res.devVah[i] = rowHigh(va.vahRow, geo);
        res.devVal[i] = rowLow(va.valRow, geo);
      }
    }

    // 7. Niveaux de la séance précédente et POC nus à tracer.
    if (prev && nl) {
      res.prevPoc[i] = prev.poc; res.prevVah[i] = prev.vah; res.prevVal[i] = prev.val;
      for (var k = 0; k < cfg.hvnCount; k++) res.hvn[k][i] = k < prev.hvn.length ? prev.hvn[k].price : null;
      for (k = 0; k < cfg.lvnCount; k++) res.lvn[k][i] = k < prev.lvn.length ? prev.lvn[k].price : null;
    }
    if (cfg.nakedSlots > 0) updateNakedSlots(i, prev, nakedActive, testedNow, res.levelsChanged[i], slots, res);

    // 8. Moyennes glissantes (pour les bougies suivantes).
    var tr = prevClose === null ? h - l : Math.max(h - l, Math.abs(h - prevClose), Math.abs(l - prevClose));
    atrWin.push(tr);
    volWin.push(v > 0 && isFinite(v) ? v : 0);
    prevClose = c;
  }

  res.lastClose = prevClose;
  for (q = 0; q < res.events.length; q++) res.events[q].provisional = res.events[q].bar === n - 1;
  evaluateEvents(res, bars, cfg);
  return res;
}

function finalizeSession(prof, key, lastBar, bars, timeScale, cfg, geo) {
  var pr = pocRow(prof);
  var va = valueArea(prof, pr, cfg.valueAreaPct, cfg.vaMethod);
  var nodes = volumeNodes(prof, pr, cfg);
  var hvn = [], lvn = [];
  for (var k = 0; k < nodes.hvn.length && k < cfg.hvnCount; k++) {
    hvn.push({ row: nodes.hvn[k].row, price: rowCenter(nodes.hvn[k].row, geo), strength: nodes.hvn[k].strength });
  }
  for (k = 0; k < nodes.lvn.length && k < cfg.lvnCount; k++) {
    var x = nodes.lvn[k];
    lvn.push({ row: x.row, price: rowCenter(x.row, geo), depth: x.depth,
      lo: rowLow(x.loRow, geo), hi: rowHigh(x.hiRow, geo) });
  }
  var out = {
    key: key, lastBar: lastBar, total: prof.total,
    pocRow: pr, vahRow: va.vahRow, valRow: va.valRow,
    poc: rowCenter(pr, geo), vah: rowHigh(va.vahRow, geo), val: rowLow(va.valRow, geo),
    hvn: hvn, lvn: lvn,
    label: dateLabel(barTimeMs(bars[lastBar]))
  };
  // Niveaux de réaction issus de cette séance (calculés une fois).
  out.levels = [
    { id: 'ppoc@' + key, type: 'ppoc', price: out.poc },
    { id: 'vah@' + key, type: 'vah', price: out.vah },
    { id: 'val@' + key, type: 'val', price: out.val }
  ];
  for (k = 0; k < hvn.length; k++) out.levels.push({ id: 'hvn' + k + '@' + key, type: 'hvn', price: hvn[k].price });
  for (k = 0; k < lvn.length; k++) out.levels.push({ id: 'lvn' + k + '@' + key, type: 'lvn', price: lvn[k].price });
  return out;
}

// Niveaux sur lesquels on cherche des réactions à la bougie courante.
function referenceLevels(prev, nakedActive) {
  var out = prev ? prev.levels.slice() : [];
  var tmp = nakedActive.slice().sort(function (a, b) { return a.created - b.created; });
  for (var q = 0; q < tmp.length; q++) {
    // Le POC de la séance précédente est déjà le « POC précédent ».
    if (!prev || tmp[q].key !== prev.key) out.push(tmp[q].level);
  }
  return out;
}

/**
 * POC nus tracés : un emplacement (tracé) par POC, du début de la séance qui suit
 * la séance précédente jusqu'à la bougie du retest incluse. Emplacements pleins :
 * le plus ancien POC cède sa place (il reste nu, mais n'est plus tracé).
 */
function updateNakedSlots(i, prev, nakedActive, testedNow, changed, slots, res) {
  // Un POC devient traçable quand une séance plus récente se termine (changed).
  var candidates = changed ? nakedActive.concat(testedNow) : [];
  candidates.sort(function (a, b) { return a.created - b.created; });
  for (var q = 0; q < candidates.length; q++) {
    var e = candidates[q];
    var eligible = prev !== null && e.key !== prev.key && !e.evicted;
    if (!eligible || e.slot >= 0) continue;
    var free = -1;
    for (var k = 0; k < slots.length; k++) if (slots[k] === null) { free = k; break; }
    if (free < 0) {
      for (k = 0; k < slots.length; k++) {
        if (free < 0 || slots[k].entry.created < slots[free].entry.created) free = k;
      }
      slots[free].entry.evicted = true;
      slots[free].entry.slot = -1;
    }
    slots[free] = { entry: e, at: i };
    e.slot = free;
  }
  for (k = 0; k < slots.length; k++) {
    var sl = slots[k];
    if (sl === null) continue;
    if (res.naked[k].length) res.naked[k][i] = sl.at === i ? null : sl.entry.price;   // pas de trait vertical à l'attribution
    if (sl.entry.testedBar === i) { sl.entry.slot = -1; slots[k] = null; }
  }
}

// -----------------------------------------------------------------------------
//  Réactions sur les niveaux
//  Contact : la bougie touche le niveau (± touchAtr x ATR) alors que la clôture
//  précédente était nettement d'un côté. Réaction confirmée : dans les confirmBars
//  bougies, une clôture à reactAtr x ATR du niveau, du côté d'origine, avant toute
//  clôture à breakAtr x ATR de l'autre côté (niveau cassé = pas d'événement).
// -----------------------------------------------------------------------------
function reactionStep(i, bars, o, h, l, c, prevClose, levels, atr, volAvg, rx, cfg, res) {
  var tol = cfg.touchAtr * atr, react = cfg.reactAtr * atr, brk = cfg.breakAtr * atr;
  for (var k = 0; k < levels.length; k++) {
    var lv = levels[k];
    if (rx.states[lv.id]) continue;
    var P = lv.price;
    if (!(l <= P + tol && h >= P - tol)) continue;
    var dir = prevClose > P + tol ? 1 : (prevClose < P - tol ? -1 : 0);
    if (dir === 0) continue;
    var last = rx.lastEvent[lv.id + ':' + dir];
    if (last !== undefined && i - last < cfg.cooldownBars) continue;
    rx.states[lv.id] = { level: lv, dir: dir, touchBar: i, atr: atr, volAvg: volAvg,
      confluence: countConfluence(levels, lv, cfg.confluenceAtr * atr), probe: false };
    rx.order.push(lv.id);
  }
  var keep = [];
  for (var q = 0; q < rx.order.length; q++) {
    var id = rx.order[q], st = rx.states[id];
    if (!st) continue;
    var Q = st.level.price, d = st.dir;
    if (d > 0 && l < Q - tol) st.probe = true;
    if (d < 0 && h > Q + tol) st.probe = true;
    if (d > 0 ? c >= Q + react : c <= Q - react) {
      res.events.push(makeReactionEvent(i, st, bars, cfg));
      rx.lastEvent[id + ':' + d] = i;
      delete rx.states[id];
    } else if ((d > 0 ? c < Q - brk : c > Q + brk) || i - st.touchBar >= cfg.confirmBars - 1) {
      delete rx.states[id];
    } else {
      keep.push(id);
    }
  }
  rx.order = keep;
}

function countConfluence(levels, lv, dist) {
  var seen = {}, n = 0;
  for (var k = 0; k < levels.length; k++) {
    var x = levels[k];
    if (x.id === lv.id || Math.abs(x.price - lv.price) > dist) continue;
    var key = String(x.price);
    if (x.price === lv.price || seen[key]) continue;   // même prix = même niveau
    seen[key] = true;
    n++;
  }
  return n;
}

function makeReactionEvent(i, st, bars, cfg) {
  var tb = bars[st.touchBar];
  var to = +tb[FIELDS.open], th = +tb[FIELDS.high], tl = +tb[FIELDS.low], tc = +tb[FIELDS.close], tv = +tb[FIELDS.volume];
  if (!(tv > 0) || !isFinite(tv)) tv = 0;
  var range = th - tl;
  var wick = range > 0 ? (st.dir > 0 ? Math.min(to, tc) - tl : th - Math.max(to, tc)) / range : 0;
  var comp = {
    level: LEVEL_WEIGHTS[st.level.type],
    confluence: st.confluence === 0 ? 0 : (st.confluence === 1 ? 0.6 : 1),
    rejection: clamp(wick, 0, 1),
    volume: st.volAvg > 0 ? clamp((tv / st.volAvg - 1) / (cfg.volRatioMax - 1), 0, 1) : 0,
    speed: 1 - 0.7 * (i - st.touchBar) / Math.max(1, cfg.confirmBars - 1)
  };
  var type = st.level.type;
  return {
    bar: i, touchBar: st.touchBar, kind: 'reaction',
    category: (type === 'vah' || type === 'val') ? 'valueArea' : 'reaction',
    type: type, price: st.level.price, dir: st.dir, atr: st.atr,
    score: weightedScore(comp, REACTION_WEIGHTS), components: comp,
    label: reactionLabel(type, st.dir, st.probe) + ' ' + fmt(st.level.price) + (st.level.label ? ' (' + st.level.label + ')' : '')
  };
}

function reactionLabel(type, dir, probe) {
  if (type === 'vah') {
    if (dir > 0) return 'Rejet de la valeur au-dessus du VAH';
    return probe ? 'Échec de sortie au-dessus du VAH' : 'Rejet du VAH depuis la valeur';
  }
  if (type === 'val') {
    if (dir < 0) return 'Rejet de la valeur sous le VAL';
    return probe ? 'Échec de sortie sous le VAL' : 'Rejet du VAL depuis la valeur';
  }
  return (dir > 0 ? 'Réaction acheteuse sur ' : 'Réaction vendeuse sur ') + LEVEL_NAMES[type];
}

// -----------------------------------------------------------------------------
//  Réintégration dans la zone de valeur de la séance précédente (règle des 80 %)
//  Le prix est hors de la valeur (ouverture hors valeur, ou minOutsideBars clôtures
//  hors valeur), puis clôture acceptBars fois de suite à l'intérieur.
//  Sens attendu : vers le bord opposé de la valeur.
// -----------------------------------------------------------------------------
function newReentryState(openSide) {
  return { side: openSide, openSide: openSide, outside: 0, inside: 0, insideVol: 0 };
}

function reentryStep(i, o, h, l, c, v, prev, rs, atr, volAvg, cfg, res) {
  var vah = prev.vah, val = prev.val;
  var side = c > vah ? 1 : (c < val ? -1 : 0);
  if (side !== 0) {
    if (rs.side !== side) { rs.side = side; rs.outside = 0; }
    rs.outside++;
    rs.inside = 0; rs.insideVol = 0;
    return;
  }
  if (rs.side === 0) return;
  var fromOpen = rs.side === rs.openSide;
  if (rs.outside < cfg.minOutsideBars && !fromOpen) { rs.side = 0; rs.outside = 0; return; }
  rs.inside++;
  rs.insideVol += v > 0 ? v : 0;
  if (rs.inside < cfg.acceptBars) return;
  var width = vah - val;
  var room = rs.side > 0 ? c - val : vah - c;
  var comp = {
    openOutside: fromOpen ? 1 : 0,
    timeOutside: clamp(rs.outside / (2 * cfg.minOutsideBars), 0, 1),
    volume: volAvg > 0 ? clamp((rs.insideVol / cfg.acceptBars / volAvg - 1) / (cfg.volRatioMax - 1), 0, 1) : 0,
    room: width > 0 ? clamp(room / width / 0.6, 0, 1) : 0
  };
  res.events.push({
    bar: i, kind: 'reentry', category: 'reentry', type: rs.side > 0 ? 'vah' : 'val',
    price: rs.side > 0 ? vah : val, target: rs.side > 0 ? val : vah, dir: -rs.side, atr: atr,
    score: weightedScore(comp, REENTRY_WEIGHTS), components: comp,
    label: rs.side > 0 ? 'Réintégration de la valeur par le haut, cible VAL ' + fmt(val)
                       : 'Réintégration de la valeur par le bas, cible VAH ' + fmt(vah)
  });
  if (fromOpen) rs.openSide = 0;
  rs.side = 0; rs.outside = 0; rs.inside = 0; rs.insideVol = 0;
}

function weightedScore(comp, weights) {
  var sw = 0, s = 0;
  for (var k in weights) {
    if (!weights.hasOwnProperty(k)) continue;
    sw += weights[k];
    s += weights[k] * comp[k];
  }
  return sw > 0 ? Math.round(100 * s / sw) : 0;
}

// -----------------------------------------------------------------------------
//  Statistiques : pour chaque événement validé, le prix atteint-il +evalTargetAtr
//  ATR (dans le sens attendu) avant -evalStopAtr ATR, dans les evalBars bougies
//  closes suivantes ? Si les deux sont touchés dans la même bougie : perte
//  (hypothèse prudente). Mesure d'évaluation uniquement : jamais utilisée par les
//  événements eux-mêmes.
// -----------------------------------------------------------------------------
function evaluateEvents(res, bars, cfg) {
  var lastClosed = res.n - 2;
  for (var q = 0; q < res.events.length; q++) {
    var e = res.events[q];
    if (e.provisional || e.score === null || !(e.atr > 0)) { e.outcome = null; continue; }
    var entry = +bars[e.bar][FIELDS.close];
    var tgt = entry + e.dir * cfg.evalTargetAtr * e.atr;
    var stp = entry - e.dir * cfg.evalStopAtr * e.atr;
    var outcome = null;
    var end = Math.min(e.bar + cfg.evalBars, lastClosed);
    for (var k = e.bar + 1; k <= end; k++) {
      var hk = +bars[k][FIELDS.high], lk = +bars[k][FIELDS.low];
      var hitT = e.dir > 0 ? hk >= tgt : lk <= tgt;
      var hitS = e.dir > 0 ? lk <= stp : hk >= stp;
      if (hitS) { outcome = 'loss'; break; }
      if (hitT) { outcome = 'win'; break; }
    }
    if (outcome === null) outcome = e.bar + cfg.evalBars <= lastClosed ? 'none' : 'open';
    e.outcome = outcome;
  }
}

// =============================================================================
//  Sessions (heure de New York ; même code que l'indicateur VWAP, testé)
// =============================================================================

// Bornes de l'heure d'été de l'année en cours de traitement (évite de les recalculer à chaque bougie).
var DST_CACHE = { from: 1, to: 0, start: 0, end: 0 };

function usEasternOffsetMinutes(utcMs) {
  var c = DST_CACHE;
  if (!(utcMs >= c.from && utcMs < c.to)) {
    var year = new Date(utcMs).getUTCFullYear();
    c.from = Date.UTC(year, 0, 1);
    c.to = Date.UTC(year + 1, 0, 1);
    c.start = Date.UTC(year, 2, nthSundayOfMonth(year, 2, 2), 7, 0);
    c.end = Date.UTC(year, 10, nthSundayOfMonth(year, 10, 1), 6, 0);
  }
  return (utcMs >= c.start && utcMs < c.end) ? -240 : -300;
}

function nthSundayOfMonth(year, month, nth) {
  var firstDow = new Date(Date.UTC(year, month, 1)).getUTCDay();
  return 1 + ((7 - firstDow) % 7) + 7 * (nth - 1);
}

function sessionOf(instantUtc, startMin, endMin) {
  var offsetMs = usEasternOffsetMinutes(instantUtc) * MS_PER_MINUTE;
  var etMs = instantUtc + offsetMs;
  var shifted = etMs - startMin * MS_PER_MINUTE;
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

function firstBarOpen(bars, timeScale) {
  var t = barTimeMs(bars[0]);
  return TIME_IS_BAR_OPEN ? t : t - inferBarPeriodMs(bars, timeScale);
}

function inferBarPeriodMs(bars, timeScale) {
  var best = 0;
  var limit = Math.min(bars.length, 500);
  for (var i = 1; i < limit; i++) {
    var d = barTimeMs(bars[i]) - barTimeMs(bars[i - 1]);
    if (d > 0 && (best === 0 || d < best)) best = d;
  }
  return best > 0 ? best : MS_PER_MINUTE;
}

function nyDate(utcMs) { return new Date(utcMs + usEasternOffsetMinutes(utcMs) * MS_PER_MINUTE); }
function two(x) { return (x < 10 ? '0' : '') + x; }
function dateLabel(utcMs) { var d = nyDate(utcMs); return two(d.getUTCDate()) + '/' + two(d.getUTCMonth() + 1); }
function timeLabel(utcMs) { var d = nyDate(utcMs); return two(d.getUTCHours()) + ':' + two(d.getUTCMinutes()); }

// =============================================================================
//  Réglages
// =============================================================================

function opt(inputs, name) {
  if (inputs && inputs[name] !== undefined && inputs[name] !== null && inputs[name] !== '') return inputs[name];
  return DEFAULTS[name];
}

function optBool(inputs, name) {
  var v = opt(inputs, name);
  if (typeof v === 'string') return v.toLowerCase() === 'true';
  return !!v;
}

function optNumber(inputs, name) {
  var v = opt(inputs, name);
  if (typeof v === 'string') v = v.replace(',', '.').trim();
  return v === '' ? NaN : +v;
}

function optChoice(inputs, name, choices) {
  var v = String(opt(inputs, name)).toLowerCase();
  if (choices.indexOf(v) < 0) {
    throw new Error('ILIAN VP : ' + name + ' "' + v + '" inconnu (' + choices.join(', ') + ').');
  }
  return v;
}

function optRange(inputs, name, min, max, integer) {
  var x = optNumber(inputs, name);
  if (!isFinite(x) || x < min || x > max || (integer && Math.floor(x) !== x)) {
    throw new Error('ILIAN VP : ' + name + ' invalide (' + (integer ? 'entier ' : '') + 'de ' + min + ' à ' + max + ').');
  }
  return x;
}

function parseHHMM(text, label) {
  var m = /^\s*(\d{1,2}):(\d{2})\s*$/.exec(String(text));
  if (!m || +m[1] > 23 || +m[2] > 59) {
    throw new Error('ILIAN VP : heure "' + text + '" invalide pour ' + label + ' (format HH:MM attendu).');
  }
  return +m[1] * 60 + +m[2];
}

function readConfig(inputs) {
  var cfg = { inputs: inputs };
  cfg.mode = optChoice(inputs, 'mode', ['levels', 'score']);
  var session = optChoice(inputs, 'session', ['globex', 'rth', 'custom']);
  if (session === 'rth') { cfg.sessionStartMin = 570; cfg.sessionEndMin = 960; }
  else if (session === 'custom') {
    cfg.sessionStartMin = parseHHMM(opt(inputs, 'customStart'), 'customStart');
    cfg.sessionEndMin = parseHHMM(opt(inputs, 'customEnd'), 'customEnd');
  } else { cfg.sessionStartMin = 1080; cfg.sessionEndMin = 1020; }

  var tickRaw = opt(inputs, 'tickSize');
  if (String(tickRaw).toLowerCase() === 'auto') cfg.tickSize = 0;
  else cfg.tickSize = optRange(inputs, 'tickSize', 1e-8, 1e6, false);
  cfg.rowTicks = optRange(inputs, 'rowTicks', 1, 1000, true);
  cfg.distribution = optChoice(inputs, 'distribution', ['uniform', 'typical']);
  cfg.valueAreaPct = optRange(inputs, 'valueAreaPct', 1, 100, false);
  cfg.vaMethod = optChoice(inputs, 'vaMethod', ['pairs', 'single']);
  cfg.smoothRows = optRange(inputs, 'smoothRows', 1, 51, true);
  if (cfg.smoothRows % 2 === 0) cfg.smoothRows += 1;
  cfg.hvnMinPct = optRange(inputs, 'hvnMinPct', 0, 100, false);
  cfg.lvnMaxPct = optRange(inputs, 'lvnMaxPct', 1, 99, false);
  cfg.hvnCount = optRange(inputs, 'hvnCount', 0, 10, true);
  cfg.lvnCount = optRange(inputs, 'lvnCount', 0, 10, true);
  cfg.nakedSlots = optRange(inputs, 'nakedSlots', 0, 20, true);
  cfg.nakedTouchTicks = optRange(inputs, 'nakedTouchTicks', 0, 1000, true);

  cfg.atrLength = optRange(inputs, 'atrLength', 1, 500, true);
  cfg.touchAtr = optRange(inputs, 'touchAtr', 0, 10, false);
  cfg.reactAtr = optRange(inputs, 'reactAtr', 0.01, 20, false);
  cfg.breakAtr = optRange(inputs, 'breakAtr', 0.01, 20, false);
  cfg.confirmBars = optRange(inputs, 'confirmBars', 1, 50, true);
  cfg.cooldownBars = optRange(inputs, 'cooldownBars', 0, 1000, true);
  cfg.confluenceAtr = optRange(inputs, 'confluenceAtr', 0, 20, false);
  cfg.volLookback = optRange(inputs, 'volLookback', 1, 500, true);
  cfg.volRatioMax = optRange(inputs, 'volRatioMax', 1.01, 100, false);
  cfg.minOutsideBars = optRange(inputs, 'minOutsideBars', 1, 500, true);
  cfg.acceptBars = optRange(inputs, 'acceptBars', 1, 100, true);
  cfg.alertThreshold = optRange(inputs, 'alertThreshold', 0, 100, false);
  cfg.evalBars = optRange(inputs, 'evalBars', 1, 1000, true);
  cfg.evalTargetAtr = optRange(inputs, 'evalTargetAtr', 0.01, 50, false);
  cfg.evalStopAtr = optRange(inputs, 'evalStopAtr', 0.01, 50, false);
  cfg.maxBars = optRange(inputs, 'maxBars', 0, 1e7, true);

  var bools = ['showDevPoc', 'showDevVa', 'showPrevPoc', 'showPrevVa', 'showHvn', 'showLvn', 'showNaked',
    'showInfo', 'hideSessionConnector', 'hidePartialSession', 'alertReactions', 'alertValueArea',
    'alertReentry', 'alertLowAcceptance', 'showProvisional'];
  for (var k = 0; k < bools.length; k++) cfg[bools[k]] = optBool(inputs, bools[k]);
  cfg.needDev = cfg.mode === 'levels' && (cfg.showDevPoc || cfg.showDevVa);
  return cfg;
}

// =============================================================================
//  Sorties
// =============================================================================

function buildLevelPlots(res, cfg) {
  var inputs = cfg.inputs, n = res.n, plots = [];
  // Masquages appliqués sur place (les séries de res ne servent plus ensuite).
  function dev(values) {
    for (var i = 0; i < n; i++) {
      if ((cfg.hideSessionConnector && res.sessionStart[i]) || (cfg.hidePartialSession && res.partial[i])) values[i] = null;
    }
    return values;
  }
  function lvl(values) {
    if (cfg.hideSessionConnector) for (var i = 0; i < n; i++) if (res.levelsChanged[i]) values[i] = null;
    return values;
  }
  function add(title, values, colorName, widthName) {
    var w = optNumber(inputs, widthName);
    plots.push({ title: title, values: values, color: opt(inputs, colorName), width: w > 0 ? w : DEFAULTS[widthName] });
  }
  if (cfg.showDevPoc) add('POC séance', dev(res.devPoc), 'devPocColor', 'devWidth');
  if (cfg.showDevVa) {
    add('VAH séance', dev(res.devVah), 'devVaColor', 'devWidth');
    add('VAL séance', dev(res.devVal), 'devVaColor', 'devWidth');
  }
  if (cfg.showPrevPoc) add('POC précédent', lvl(res.prevPoc), 'pocColor', 'pocWidth');
  if (cfg.showPrevVa) {
    add('VAH précédent', lvl(res.prevVah), 'vaColor', 'vaWidth');
    add('VAL précédent', lvl(res.prevVal), 'vaColor', 'vaWidth');
  }
  var k;
  if (cfg.showHvn) for (k = 0; k < cfg.hvnCount; k++) add('HVN ' + (k + 1), lvl(res.hvn[k]), 'hvnColor', 'nodeWidth');
  if (cfg.showLvn) for (k = 0; k < cfg.lvnCount; k++) add('LVN ' + (k + 1), lvl(res.lvn[k]), 'lvnColor', 'nodeWidth');
  if (cfg.showNaked) {
    for (k = 0; k < cfg.nakedSlots; k++) {
      var sl = res.slots[k];
      var title = 'POC nu ' + (k + 1) + (sl ? ' ' + fmt(sl.entry.price) + ' (' + sl.entry.label + ')' : '');
      add(title, res.naked[k], 'nakedColor', 'nakedWidth');
    }
  }
  if (cfg.showInfo) {
    plots.push(textPlot(nakedSummary(res) + ' · ' + lastEventText(res, cfg, false), n, opt(inputs, 'infoColor')));
  }
  return plots;
}

function buildScoreOutput(res, cfg) {
  var inputs = cfg.inputs, n = res.n;
  var bull = new Array(n), bear = new Array(n), low = new Array(n);
  for (var i = 0; i < n; i++) { bull[i] = 0; bear[i] = 0; low[i] = res.inLowAccept[i] ? 10 : null; }
  if (n > 0 && !cfg.showProvisional) { bull[n - 1] = null; bear[n - 1] = null; }
  for (var q = 0; q < res.events.length; q++) {
    var e = res.events[q];
    if (e.score === null || (e.provisional && !cfg.showProvisional)) continue;
    if (e.dir > 0) bull[e.bar] = Math.max(bull[e.bar] || 0, e.score);
    else bear[e.bar] = Math.min(bear[e.bar] || 0, -e.score);
  }
  var sw = optNumber(inputs, 'scoreWidth');
  sw = sw > 0 ? sw : DEFAULTS.scoreWidth;
  var plots = [
    { title: 'Réaction acheteuse', values: bull, color: opt(inputs, 'bullColor'), width: sw },
    { title: 'Réaction vendeuse', values: bear, color: opt(inputs, 'bearColor'), width: sw },
    { title: 'Faible acceptation', values: low, color: opt(inputs, 'lowAcceptColor'), width: 1 }
  ];
  if (cfg.showInfo) {
    plots.push(textPlot(lastEventText(res, cfg, true), n, opt(inputs, 'infoColor')));
    plots.push(textPlot(statsText(res, cfg), n, opt(inputs, 'infoColor')));
  }
  return { plots: plots, range: { min: -100, max: 100 }, guides: [cfg.alertThreshold, -cfg.alertThreshold] };
}

// Tracé sans valeur : seule sa légende sert (texte).
function textPlot(text, n, color) {
  return { title: text, values: nulls(n), color: color, width: 1 };
}

function isAlert(e, cfg) {
  if (e.category === 'lowAcceptance') return cfg.alertLowAcceptance;
  if (e.score === null || e.score < cfg.alertThreshold) return false;
  if (e.category === 'valueArea') return cfg.alertValueArea;
  if (e.category === 'reentry') return cfg.alertReentry;
  return cfg.alertReactions;
}

/** Dernier événement (ou dernière alerte) sur bougie close. */
function lastEvent(res, cfg, alertsOnly) {
  for (var q = res.events.length - 1; q >= 0; q--) {
    var e = res.events[q];
    if (e.provisional && !cfg.showProvisional) continue;
    if (alertsOnly && !isAlert(e, cfg)) continue;
    return e;
  }
  return null;
}

function lastEventText(res, cfg, alertsOnly) {
  var e = lastEvent(res, cfg, alertsOnly);
  if (!e) return alertsOnly ? 'Aucune alerte' : 'Aucun événement';
  return (alertsOnly ? 'Dernière alerte : ' : 'Dernier événement : ') + describeEvent(res, e);
}

function describeEvent(res, e) {
  var t = res.barTimes ? res.barTimes[e.bar] : null;
  var when = t !== null && t !== undefined ? dateLabel(t) + ' ' + timeLabel(t) + ' NY — ' : '';
  return when + e.label + (e.score !== null ? ' · ' + e.score + '/100 ' + (e.dir > 0 ? 'haussier' : 'baissier') : '') +
    (e.provisional ? ' (provisoire)' : '');
}

function nakedSummary(res) {
  var above = null, below = null, count = 0, drawn = 0, last = res.lastClose;
  for (var q = 0; q < res.nakedAll.length; q++) {
    var e = res.nakedAll[q];
    if (e.testedBar !== null) continue;
    count++;
    if (e.slot >= 0) drawn++;
    if (last === null) continue;
    if (e.price >= last && (above === null || e.price < above.price)) above = e;
    if (e.price < last && (below === null || e.price > below.price)) below = e;
  }
  if (count === 0) return 'POC nus : aucun';
  return 'POC nus : ' + count + ' (' + drawn + ' tracés)' +
    (above ? ' · au-dessus ' + fmt(above.price) + ' (' + above.label + ')' : '') +
    (below ? ' · au-dessous ' + fmt(below.price) + ' (' + below.label + ')' : '');
}

function statsText(res, cfg) {
  var hi = { n: 0, w: 0, l: 0, x: 0 }, lo = { n: 0, w: 0, l: 0, x: 0 };
  for (var q = 0; q < res.events.length; q++) {
    var e = res.events[q];
    if (e.score === null || e.outcome === null || e.outcome === 'open' || e.outcome === undefined) continue;
    var bk = e.score >= cfg.alertThreshold ? hi : lo;
    bk.n++;
    if (e.outcome === 'win') bk.w++; else if (e.outcome === 'loss') bk.l++; else bk.x++;
  }
  function f(bk) {
    if (bk.n === 0) return 'aucun';
    return bk.n + ' évén., ' + Math.round(100 * bk.w / bk.n) + ' % gagnants (' + bk.w + ' G / ' + bk.l + ' P / ' +
      bk.x + ' sans issue)' + (bk.n < 30 ? ', échantillon trop petit' : '');
  }
  return 'Stats +' + cfg.evalTargetAtr + ' ATR avant -' + cfg.evalStopAtr + ' ATR en ' + cfg.evalBars +
    ' bougies — score ≥ ' + cfg.alertThreshold + ' : ' + f(hi) + ' · score < ' + cfg.alertThreshold + ' : ' + f(lo);
}

// =============================================================================
//  Utilitaires
// =============================================================================

function RingSum(len) { this.len = len; this.buf = new Array(len); this.idx = 0; this.count = 0; this.sum = 0; }
RingSum.prototype.push = function (x) {
  if (this.count === this.len) this.sum -= this.buf[this.idx];
  else this.count++;
  this.buf[this.idx] = x;
  this.sum += x;
  this.idx = (this.idx + 1) % this.len;
};

function filled(n, x) {
  if (typeof Array.prototype.fill === 'function') return new Array(n).fill(x);
  var a = new Array(n); for (var i = 0; i < n; i++) a[i] = x; return a;
}
function nulls(n) { return filled(n, null); }
function falses(n) { return filled(n, false); }
function matrix(k, n) { var m = []; for (var j = 0; j < k; j++) m.push(nulls(n)); return m; }
function clamp(x, a, b) { return x < a ? a : (x > b ? b : x); }
function fmt(p) { return String(Math.round(p * 1e6) / 1e6); }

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
    throw new Error('ILIAN VP : heure des bougies (champ "time") introuvable ou illisible.');
  }
  var names = ['open', 'high', 'low', 'close'];
  for (var k = 0; k < names.length; k++) {
    var field = FIELDS[names[k]];
    if (typeof b[field] !== 'number' || !isFinite(b[field])) {
      throw new Error('ILIAN VP : champ "' + field + '" (' + names[k] + ') introuvable dans les bougies.');
    }
  }
}

// Le volume est facultatif dans le contrat (v?) : il faut au moins une bougie qui en porte.
function hasVolumeField(bars) {
  for (var i = 0; i < bars.length; i++) {
    var v = bars[i][FIELDS.volume];
    if (typeof v === 'number' && isFinite(v)) return true;
  }
  return false;
}
