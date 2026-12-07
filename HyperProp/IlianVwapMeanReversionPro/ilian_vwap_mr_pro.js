// =============================================================================
//  ILIAN VWAP MEAN REVERSION PRO  —  Hyperprop Script  —  v2.0.0
//  Futures NQ / MNQ et GC / MGC, scalping en 1 min et 5 min.
//
//  Repère les moments où le prix s'éloigne excessivement de sa VWAP de session
//  et présente des conditions favorables à un retour vers elle :
//    1. VWAP de session pondérée par le volume (CME 18:00 New York, RTH, libre)
//    2. Bandes ±1 / ±2 / ±3 écarts-types (pondérés par le volume)
//    3. Extension excessive : écart en σ, vitesse, durée, amplitude des bougies
//    4. Surachat / survente RELATIFS À LA VWAP : NEUTRAL, STRETCHED,
//       OVERBOUGHT / OVERSOLD (±2σ), EXTREME (±3σ)
//    5. Rejet sur une bande : mèche à travers la bande et clôture à l'intérieur,
//       réintégration, pin bar, avalement
//    6. Confirmation par une bougie de retournement
//    7. Filtre de tendance : bloque les trades contre une tendance très forte
//  Score de conviction /100 : distance à la VWAP, intensité de l'extension,
//  rejet, volume, structure de marché, delta (INDISPONIBLE dans Hyperprop : les
//  scripts ne reçoivent ni bid/ask ni transactions ; jamais simulé).
//  Objectifs : TARGET 1 = bande intermédiaire, TARGET 2 = VWAP.
//
//  GARANTIES
//    - La décision de la bougie i n'utilise que les bougies 0..i (pas de repaint,
//      pas de signal anticipé).
//    - SETUP = configuration en formation (rejet vu, confirmation attendue).
//      SIGNAL = confirmé à la clôture de la bougie de retournement, puis figé.
//      Sur la bougie en cours, un signal reste « provisoire » jusqu'à sa clôture.
//    - Aucun ordre n'est passé.
//
//  CONTRAT : docs.hyperprop.com/indicators — réglages input.*, compute(bars,
//  inputs, hp, chart), bougies { time: Date, o, h, l, c, v }.
//  INSTALLATION : Indicators -> My scripts -> Create script -> coller -> Overlay
//  -> Save & add to chart. Oscillateur ou scores : même code en "Separate pane"
//  avec le réglage "Général · Affichage".
// =============================================================================

// =============================================================================
//  RÉGLAGES — le panneau de réglages Hyperprop est généré par ces déclarations.
// =============================================================================

// ---- Général ------------------------------------------------------------------
const MODE = input.select('Général · Affichage', 'overlay', [
  { value: 'overlay', label: 'Graphique : VWAP, bandes, signaux, tableau de bord' },
  { value: 'oscillator', label: 'Volet séparé : écart à la VWAP en σ (surachat / survente)' },
  { value: 'scores', label: 'Volet séparé : scores de conviction BUY et SELL' },
]);
const PRESET = input.select('Général · Préréglage instrument', 'auto', [
  { value: 'auto', label: 'Auto : NQ / MNQ ou GC / MGC selon le symbole' },
  { value: 'NQ', label: 'NQ / MNQ' },
  { value: 'GC', label: 'GC / MGC' },
  { value: 'manual', label: 'Manuel : valeurs Manuel ci-dessous' },
]);
const LAST_BAR = input.select('Général · Dernière bougie', 'open', [
  { value: 'open', label: 'Toujours en cours : son signal est provisoire (recommandé)' },
  { value: 'clock', label: 'Close dès que son heure de fin est passée' },
]);
const MANUAL_TICK = input.float('Manuel · Taille du tick (si le graphique ne la donne pas)', 0.25, { key: 'manualTick', min: 0.000001, max: 100000, step: 0.01 });
const MANUAL_POINT_VALUE = input.float('Manuel · Valeur du point en dollars (si le graphique ne la donne pas)', 20, { key: 'manualPointValue', min: 0, max: 1000000, step: 1 });
const MANUAL_STOP_BUFFER = input.int('Manuel · Marge du stop au-delà de la mèche (ticks)', 4, { key: 'manualStopBuffer', min: 0, max: 1000 });
const MANUAL_MIN_STOP = input.int('Manuel · Stop minimum (ticks)', 8, { key: 'manualMinStop', min: 1, max: 10000 });

// ---- VWAP ---------------------------------------------------------------------
const SESSION = input.select('VWAP · Session', 'globex', [
  { value: 'globex', label: 'CME Globex : 18:00 -> 17:00 New York' },
  { value: 'rth', label: 'RTH : 09:30 -> 16:00 New York' },
  { value: 'custom', label: 'Fenêtre libre (heures ci-dessous)' },
]);
const CUSTOM_START = input.string('VWAP · Début de la fenêtre libre (HH:MM New York)', '08:20');
const CUSTOM_END = input.string('VWAP · Fin de la fenêtre libre (HH:MM New York)', '13:30');
const PRICE_SOURCE = input.select('VWAP · Prix retenu par bougie', 'hlc3', [
  { value: 'hlc3', label: '(Haut + Bas + Clôture) / 3' },
  { value: 'ohlc4', label: '(Ouverture + Haut + Bas + Clôture) / 4' },
  { value: 'hl2', label: '(Haut + Bas) / 2' },
  { value: 'close', label: 'Clôture' },
]);
const BAND1 = input.float('VWAP · Écart-type bande 1', 1, { key: 'band1', min: 0.1, max: 10, step: 0.1 });
const BAND2 = input.float('VWAP · Écart-type bande 2', 2, { key: 'band2', min: 0.1, max: 10, step: 0.1 });
const BAND3 = input.float('VWAP · Écart-type bande 3', 3, { key: 'band3', min: 0.1, max: 10, step: 0.1 });
const HIDE_CONNECTOR = input.bool('VWAP · Couper les lignes entre deux sessions', true);
const HIDE_PARTIAL = input.bool('VWAP · Masquer la session incomplète du début', true);
const SHOW_VWAP = input.bool('VWAP · Afficher la VWAP', true);
const VWAP_COLOR = input.color('VWAP · Couleur', '#B2B5BE');
const VWAP_WIDTH = input.int('VWAP · Épaisseur', 2, { key: 'vwapWidth', min: 1, max: 8 });

const LINE_STYLES = [
  { value: 'line', label: 'Continue' }, { value: 'dashed', label: 'Tirets' }, { value: 'dotted', label: 'Pointillés' },
];
const SHOW_B1 = input.bool('Bandes ±1 · Afficher', true);
const B1_UP = input.color('Bandes ±1 · Couleur haute', '#F28B82');
const B1_DN = input.color('Bandes ±1 · Couleur basse', '#81C995');
const B1_WIDTH = input.int('Bandes ±1 · Épaisseur', 1, { key: 'band1Width', min: 1, max: 8 });
const B1_STYLE = input.select('Bandes ±1 · Style', 'dotted', LINE_STYLES);
const SHOW_B2 = input.bool('Bandes ±2 · Afficher', true);
const B2_UP = input.color('Bandes ±2 · Couleur haute', '#EF5350');
const B2_DN = input.color('Bandes ±2 · Couleur basse', '#26A69A');
const B2_WIDTH = input.int('Bandes ±2 · Épaisseur', 1, { key: 'band2Width', min: 1, max: 8 });
const B2_STYLE = input.select('Bandes ±2 · Style', 'line', LINE_STYLES);
const SHOW_B3 = input.bool('Bandes ±3 · Afficher', true);
const B3_UP = input.color('Bandes ±3 · Couleur haute', '#C62828');
const B3_DN = input.color('Bandes ±3 · Couleur basse', '#00796B');
const B3_WIDTH = input.int('Bandes ±3 · Épaisseur', 2, { key: 'band3Width', min: 1, max: 8 });
const B3_STYLE = input.select('Bandes ±3 · Style', 'line', LINE_STYLES);

// ---- Zones de surachat / survente (Hyperprop n'a pas de "fill" : une boîte par bougie)
const ZONES = input.select('Zones · Remplissage', 'outer', [
  { value: 'outer', label: 'Surachat / survente seulement (au-delà de la bande 2)' },
  { value: 'all', label: 'Bandes 1 à 2 et 2 à 3' },
  { value: 'off', label: 'Aucun' },
]);
const ZONE_BARS = input.int('Zones · Profondeur (bougies récentes)', 400, { key: 'zoneBars', min: 0, max: 5000 });
const ZONE_UP_INNER = input.color('Zones · Couleur haute 1 à 2', 'rgba(239,83,80,0.08)');
const ZONE_UP_OUTER = input.color('Zones · Couleur de surachat 2 à 3', 'rgba(239,83,80,0.20)');
const ZONE_DN_INNER = input.color('Zones · Couleur basse 1 à 2', 'rgba(38,166,154,0.08)');
const ZONE_DN_OUTER = input.color('Zones · Couleur de survente 2 à 3', 'rgba(38,166,154,0.20)');

// ---- Extension et surachat / survente relatifs à la VWAP --------------------------
const ATR_LENGTH = input.int('Extension · Période ATR', 14, { key: 'atrLength', min: 1, max: 500 });
const SIGMA_FLOOR_ATR = input.float('Extension · Sigma plancher (multiple de l’ATR)', 0.5, { key: 'sigmaFloorAtr', min: 0, max: 10, step: 0.05 });
const MIN_SESSION_MINUTES = input.int('Extension · Minutes minimum depuis le début de session', 15, { key: 'minSessionMinutes', min: 0, max: 1440 });
const Z_STRETCH = input.float('Extension · Seuil de tension (σ)', 1, { key: 'zStretch', min: 0.1, max: 10, step: 0.1 });
const Z_OBOS = input.float('Extension · Seuil de surachat / survente (σ)', 2, { key: 'zObos', min: 0.1, max: 10, step: 0.1 });
const Z_EXTREME = input.float('Extension · Seuil extrême (σ)', 3, { key: 'zExtreme', min: 0.1, max: 10, step: 0.1 });
const EXT_LOOKBACK = input.int('Extension · Fenêtre de recherche de l’extrême (bougies)', 10, { key: 'extLookback', min: 1, max: 200 });
const SPEED_BARS = input.int('Extension · Vitesse : nombre de bougies', 5, { key: 'speedBars', min: 1, max: 100 });
const SPEED_FAST = input.float('Extension · Vitesse forte (ATR par bougie)', 0.5, { key: 'speedFast', min: 0.01, max: 10, step: 0.05 });
const CONSEC_MIN = input.int('Extension · Durée : clôtures consécutives au-delà de la bande 1', 3, { key: 'consecMin', min: 1, max: 500 });
const CONSEC_MAX = input.int('Extension · Durée maximale avant acceptation (clôtures)', 30, { key: 'consecMax', min: 1, max: 5000 });
const RANGE_EXP = input.float('Extension · Bougies amples (taille moyenne en ATR)', 1.3, { key: 'rangeExp', min: 1.05, max: 10, step: 0.05 });

// ---- Rejet du prix sur une bande -------------------------------------------------
const REJ_BAND = input.select('Rejet · Bande de rejet', '2', [
  { value: '1', label: 'Bande 1' }, { value: '2', label: 'Bande 2' }, { value: '3', label: 'Bande 3' },
]);
const USE_BAND_REJ = input.bool('Rejet · Mèche à travers la bande et clôture à l’intérieur', true);
const USE_REENTRY = input.bool('Rejet · Réintégration après une clôture hors bande', true);
const USE_PIN = input.bool('Rejet · Pin bar (étoile filante ou marteau)', true);
const PIN_WICK_PCT = input.float('Rejet · Pin bar : mèche minimale (% de la bougie)', 50, { key: 'pinWickPct', min: 1, max: 100, step: 1 });
const PIN_BODY_PCT = input.float('Rejet · Pin bar : corps maximal (% de la bougie)', 35, { key: 'pinBodyPct', min: 0, max: 100, step: 1 });
const USE_ENGULF = input.bool('Rejet · Avalement (engulfing)', true);
const MIN_PATTERN_ATR = input.float('Rejet · Taille minimale pin bar et avalement (multiple de l’ATR)', 0.5, { key: 'minPatternAtr', min: 0, max: 10, step: 0.05 });

// ---- Confirmation par une bougie de retournement ------------------------------------
const CONFIRM = input.select('Confirmation · Bougie de retournement', 'break', [
  { value: 'break', label: 'Clôture au-delà de l’extrême opposé du rejet (sous son bas pour SELL)' },
  { value: 'reversal', label: 'Bougie de couleur opposée clôturant au-delà du milieu du rejet' },
  { value: 'close', label: 'Clôture au-delà de la clôture du rejet' },
  { value: 'none', label: 'Aucune : signal à la clôture de la bougie de rejet' },
]);
const CONFIRM_BARS = input.int('Confirmation · Bougies maximum pour confirmer', 3, { key: 'confirmBars', min: 1, max: 50 });

// ---- Volume ---------------------------------------------------------------------------
const VOL_LENGTH = input.int('Volume · Moyenne (bougies)', 20, { key: 'volLength', min: 1, max: 500 });
const VOL_HIGH = input.float('Volume · Volume élevé sur le rejet (multiple de la moyenne)', 1.5, { key: 'volHigh', min: 1.05, max: 20, step: 0.05 });
const VOL_CLIMAX = input.float('Volume · Climax dans la poussée (multiple de la moyenne)', 2.5, { key: 'volClimax', min: 1.05, max: 50, step: 0.1 });

// ---- Structure de marché ------------------------------------------------------------
const PIVOT_LEFT = input.int('Structure · Pivot : bougies à gauche', 3, { key: 'pivotLeft', min: 1, max: 50 });
const PIVOT_RIGHT = input.int('Structure · Pivot : bougies à droite', 2, { key: 'pivotRight', min: 1, max: 50 });
const STRUCT_LOOKBACK = input.int('Structure · Recul maximal des pivots (bougies)', 40, { key: 'structLookback', min: 3, max: 500 });
const STALL_BARS = input.int('Structure · Bougies sans nouvel extrême', 2, { key: 'stallBars', min: 1, max: 50 });

// ---- Filtre de tendance ---------------------------------------------------------------
const TREND_MODE = input.select('Tendance · Filtre', 'block', [
  { value: 'block', label: 'Bloquer les signaux contre une tendance trop forte' },
  { value: 'penalize', label: 'Retirer des points au score' },
  { value: 'off', label: 'Désactivé' },
]);
const TREND_BLOCK = input.select('Tendance · Bloquer contre', 'strong', [
  { value: 'strong', label: 'Une tendance forte seulement' },
  { value: 'any', label: 'Toute tendance' },
]);
const PENALTY_STRONG = input.int('Tendance · Pénalité contre une tendance forte (points)', 25, { key: 'penaltyStrong', min: 0, max: 100 });
const PENALTY_NORMAL = input.int('Tendance · Pénalité contre une tendance (points)', 10, { key: 'penaltyNormal', min: 0, max: 100 });
const EMA_FAST = input.int('Tendance · EMA rapide', 20, { key: 'emaFast', min: 1, max: 500 });
const EMA_SLOW = input.int('Tendance · EMA lente', 50, { key: 'emaSlow', min: 2, max: 1000 });
const ADX_LENGTH = input.int('Tendance · Période ADX', 14, { key: 'adxLength', min: 2, max: 200 });
const ADX_TREND = input.float('Tendance · ADX de tendance', 25, { key: 'adxTrend', min: 1, max: 100, step: 1 });
const SLOPE_BARS = input.int('Tendance · Pente VWAP : nombre de bougies', 10, { key: 'vwapSlopeBars', min: 1, max: 500 });
const SLOPE_ATR = input.float('Tendance · Pente VWAP significative (multiple de l’ATR)', 0.3, { key: 'vwapSlopeAtr', min: 0, max: 20, step: 0.05 });

// ---- Score de conviction ---------------------------------------------------------------
const W_DIST = input.int('Score · Poids Distance à la VWAP', 20, { key: 'wDistance', min: 0, max: 100 });
const W_INT = input.int('Score · Poids Intensité de l’extension', 15, { key: 'wIntensity', min: 0, max: 100 });
const W_REJ = input.int('Score · Poids Rejet du prix', 25, { key: 'wRejection', min: 0, max: 100 });
const W_VOL = input.int('Score · Poids Volume', 15, { key: 'wVolume', min: 0, max: 100 });
const W_STRUCT = input.int('Score · Poids Structure de marché', 15, { key: 'wStructure', min: 0, max: 100 });
const W_DELTA = input.int('Score · Poids Delta (indisponible dans Hyperprop)', 10, { key: 'wDelta', min: 0, max: 100 });
const DELTA_EXCLUDE = input.bool('Score · Exclure le delta indisponible du total', true);
const CLASS_WATCH = input.int('Score · Seuil WATCH', 40, { key: 'classWatch', min: 0, max: 100 });
const CLASS_POTENTIAL = input.int('Score · Seuil POTENTIAL SETUP', 60, { key: 'classPotential', min: 0, max: 100 });
const CLASS_STRONG = input.int('Score · Seuil STRONG SETUP', 75, { key: 'classStrong', min: 0, max: 100 });
const CLASS_HIGH = input.int('Score · Seuil HIGH CONFLUENCE', 90, { key: 'classHigh', min: 0, max: 100 });

// ---- Signal ------------------------------------------------------------------------------
const SIGNAL_MIN_SCORE = input.int('Signal · Score minimum', 60, { key: 'signalMinScore', min: 0, max: 100 });
const EXT_MIN = input.select('Signal · Extension minimale obligatoire', 'obos', [
  { value: 'stretched', label: 'Tension (au-delà de la bande 1)' },
  { value: 'obos', label: 'Surachat / survente (au-delà de la bande 2)' },
  { value: 'extreme', label: 'Extrême (au-delà de la bande 3)' },
]);
const MIN_RR = input.float('Signal · R/R minimum jusqu’à la VWAP (0 = aucun)', 1, { key: 'minRR', min: 0, max: 20, step: 0.1 });
const COOLDOWN = input.int('Signal · Pause après un signal (bougies)', 5, { key: 'cooldownBars', min: 0, max: 1000 });
const ONE_PER_EXTENSION = input.bool('Signal · Un seul signal par extension', true);
const SIGNAL_WINDOW = input.string('Signal · Plage horaire New York HH:MM-HH:MM (vide = toute la session)', '');
const SHOW_PROVISIONAL = input.bool('Signal · Afficher le signal provisoire de la bougie en cours', true);

// ---- Objectifs ------------------------------------------------------------------------------
const LEVELS_MODE = input.select('Objectifs · Lignes du trade', 'last', [
  { value: 'last', label: 'Dernier signal' },
  { value: 'all', label: 'Vingt derniers signaux' },
  { value: 'off', label: 'Aucune' },
]);
const TP1_MODE = input.select('Objectifs · TARGET 1', 'inner', [
  { value: 'inner', label: 'Bande intermédiaire ±1 (mi-chemin si l’entrée est déjà en deçà)' },
  { value: 'next', label: 'Première bande entre l’entrée et la VWAP' },
  { value: 'mid', label: 'Mi-chemin entre l’entrée et la VWAP' },
]);
const LEVEL_BARS = input.int('Objectifs · Longueur des lignes (bougies)', 20, { key: 'levelBars', min: 1, max: 1000 });

// ---- Repères ---------------------------------------------------------------------------------
const LABEL_STYLE = input.select('Repères · Texte des signaux', 'score', [
  { value: 'score', label: 'BUY / SELL et score' },
  { value: 'full', label: 'BUY / SELL, score et classe' },
  { value: 'minimal', label: 'BUY / SELL seulement' },
]);
const SHOW_SETUPS = input.bool('Repères · Configuration en formation (SETUP)', true);
const SHOW_REJ_SIGNAL = input.bool('Repères · Bougie de rejet des signaux confirmés', true);
const SHOW_FAILED = input.bool('Repères · Configurations échouées (invalidées, expirées, filtrées)', false);
const MAX_SHOWN = input.int('Repères · Nombre maximum par type', 300, { key: 'maxShown', min: 1, max: 600 });
const BULL_COLOR = input.color('Repères · Couleur BUY', '#26A69A');
const BEAR_COLOR = input.color('Repères · Couleur SELL', '#EF5350');

// ---- Tableau de bord ---------------------------------------------------------------------------
const POSITIONS = [
  { value: 'top-right', label: 'En haut à droite' }, { value: 'top-left', label: 'En haut à gauche' },
  { value: 'top-center', label: 'En haut au centre' }, { value: 'middle-right', label: 'Au milieu à droite' },
  { value: 'middle-left', label: 'Au milieu à gauche' }, { value: 'middle-center', label: 'Au centre' },
  { value: 'bottom-right', label: 'En bas à droite' }, { value: 'bottom-left', label: 'En bas à gauche' },
  { value: 'bottom-center', label: 'En bas au centre' },
];
const SHOW_DASH = input.bool('Tableau · Afficher', true);
const DASH_POSITION = input.select('Tableau · Position', 'top-right', POSITIONS);
const DASH_SIZE = input.int('Tableau · Taille du texte (px)', 11, { key: 'dashSize', min: 7, max: 24 });
const DASH_DETAIL = input.select('Tableau · Contenu', 'compact', [
  { value: 'compact', label: 'Compact (scalping)' },
  { value: 'full', label: 'Complet : détail du score' },
]);

// ---- Statistiques -------------------------------------------------------------------------------
const SHOW_STATS = input.bool('Stats · Afficher', true);
const STATS_POSITION = input.select('Stats · Position', 'bottom-left', POSITIONS);
const STATS_DETAIL = input.select('Stats · Contenu', 'compact', [
  { value: 'compact', label: 'Compact : total, BUY, SELL, net' },
  { value: 'full', label: 'Complet : par session (Asie, Londres, New York)' },
]);
const EVAL_TARGET = input.select('Stats · Sortie évaluée', 'split', [
  { value: 'split', label: 'Moitié à TARGET 1, stop au prix d’entrée, reste à TARGET 2' },
  { value: 'tp1', label: 'Tout à TARGET 1 (bande intermédiaire)' },
  { value: 'tp2', label: 'Tout à TARGET 2 (VWAP)' },
]);
const EVAL_MAX_BARS = input.int('Stats · Durée maximale d’un trade (bougies)', 60, { key: 'evalMaxBars', min: 1, max: 5000 });
const EVAL_SESSION_END = input.bool('Stats · Sortie à la fin de la session', true);
const COMMISSION = input.float('Stats · Commission aller-retour (dollars par contrat)', 0, { key: 'commission', min: 0, max: 1000, step: 0.1 });
const SLIPPAGE_TICKS = input.int('Stats · Glissement par côté (ticks)', 1, { key: 'slippageTicks', min: 0, max: 100 });

// ---- Alertes (affichées : Hyperprop ne permet pas d'alertes de script) -----------------------------
const ALERT_BAND2 = input.bool('Alertes · Bande 2 touchée (surachat / survente)', true);
const ALERT_BAND3 = input.bool('Alertes · Bande 3 touchée (extrême)', true);
const ALERT_SETUP = input.bool('Alertes · Configuration en formation', true);
const ALERT_SIGNAL = input.bool('Alertes · Signal BUY ou SELL confirmé', true);
const ALERT_SCORE = input.bool('Alertes · Score au-dessus du seuil', false);
const ALERT_SCORE_MIN = input.int('Alertes · Seuil de score', 75, { key: 'alertScoreMin', min: 0, max: 100 });
const ALERT_ROWS = input.int('Alertes · Nombre affiché dans le tableau', 2, { key: 'alertRows', min: 0, max: 20 });
const ALERT_MARKERS = input.bool('Alertes · Repères sur le graphique', false);

// ---- Volets séparés -------------------------------------------------------------------------------
const OSC_STYLE = input.select('Volet · Oscillateur', 'histogram', [
  { value: 'histogram', label: 'Histogramme rouge (au-dessus) / vert (au-dessous)' },
  { value: 'line', label: 'Courbe' },
]);
const OSC_COLOR = input.color('Volet · Couleur de la courbe', '#B2B5BE');
const SCORE_STYLE = input.select('Volet · Scores', 'lines', [
  { value: 'lines', label: 'Deux courbes de 0 à 100' },
  { value: 'mirror', label: 'Miroir : BUY en haut, SELL en bas' },
]);

// =============================================================================
//  CONSTANTES
// =============================================================================
const VERSION = '2.0.0';
const MS_MINUTE = 60000;
const MS_DAY = 86400000;
const DST_CACHE = {};

// Valeurs de départ par instrument : prudentes, NON optimisées (voir README).
// Tick et valeur du point ne servent que si le graphique ne les fournit pas.
const PRESETS = {
  NQ: { name: 'NQ', tick: 0.25, pointValue: 20, microPointValue: 2, stopBuffer: 4, minStop: 8 },
  GC: { name: 'GC', tick: 0.1, pointValue: 100, microPointValue: 10, stopBuffer: 3, minStop: 6 },
};

const LEVEL_INDEX = { stretched: 1, obos: 2, extreme: 3 };

// Pondérations internes de chaque composante (documentées dans le README).
const INT_PARTS = { speed: 0.4, duration: 0.3, expansion: 0.3 };
const REJ_PARTS = { band: 0.3, reentry: 0.2, pattern: 0.2, wick: 0.3 };
const VOL_PARTS = { rejection: 0.7, climax: 0.3 };
const STRUCT_PARTS = { sweep: 0.4, shift: 0.4, stall: 0.2 };

const DASH_BG = 'rgba(14,17,23,0.88)';
const DASH_BORDER = '#2A2E39';
const DASH_TEXT = '#D1D4DC';
const DASH_MUTED = '#787B86';
const DASH_TITLE = '#F59E0B';
const WARN = '#FFB74D';

// =============================================================================
//  POINT D'ENTRÉE
// =============================================================================
function compute(bars, inputs, hp, chart) {
  const ctx = chart || (hp && hp.chart) || {};
  if (!bars || !bars.length) return { plots: [] };
  const P = readParams(ctx);
  const A = analyze(bars, P);
  if (P.mode === 'oscillator') return buildOscillator(A, P);
  if (P.mode === 'scores') return buildScorePane(A, P);
  return buildOverlay(A, P);
}

// =============================================================================
//  PARAMÈTRES
// =============================================================================
function readParams(ctx) {
  const P = {
    mode: MODE === 'oscillator' || MODE === 'scores' ? MODE : 'overlay',
    lastBar: LAST_BAR === 'clock' ? 'clock' : 'open',
    priceSource: PRICE_SOURCE,
    m1: num(BAND1, 'Bande 1'), m2: num(BAND2, 'Bande 2'), m3: num(BAND3, 'Bande 3'),
    hideConnector: !!HIDE_CONNECTOR, hidePartial: !!HIDE_PARTIAL,
    zones: ZONES, zoneBars: int(ZONE_BARS),
    atrLength: int(ATR_LENGTH), sigmaFloorAtr: num(SIGMA_FLOOR_ATR, 'Sigma plancher'),
    minSessionMinutes: num(MIN_SESSION_MINUTES, 'Minutes minimum'),
    zStretch: num(Z_STRETCH, 'Seuil de tension'), zObos: num(Z_OBOS, 'Seuil de surachat'), zExtreme: num(Z_EXTREME, 'Seuil extrême'),
    extLookback: int(EXT_LOOKBACK), speedBars: int(SPEED_BARS), speedFast: num(SPEED_FAST, 'Vitesse forte'),
    consecMin: int(CONSEC_MIN), consecMax: int(CONSEC_MAX), rangeExp: num(RANGE_EXP, 'Bougies amples'),
    useBandRej: !!USE_BAND_REJ, useReentry: !!USE_REENTRY, usePin: !!USE_PIN, useEngulf: !!USE_ENGULF,
    pinWickPct: num(PIN_WICK_PCT, 'Pin bar mèche'), pinBodyPct: num(PIN_BODY_PCT, 'Pin bar corps'),
    minPatternAtr: num(MIN_PATTERN_ATR, 'Taille minimale'),
    confirm: CONFIRM, confirmBars: int(CONFIRM_BARS),
    volLength: int(VOL_LENGTH), volHigh: num(VOL_HIGH, 'Volume élevé'), volClimax: num(VOL_CLIMAX, 'Climax'),
    pivotLeft: int(PIVOT_LEFT), pivotRight: int(PIVOT_RIGHT), structLookback: int(STRUCT_LOOKBACK), stallBars: int(STALL_BARS),
    trendMode: TREND_MODE, trendBlock: TREND_BLOCK,
    penaltyStrong: int(PENALTY_STRONG), penaltyNormal: int(PENALTY_NORMAL),
    emaFast: int(EMA_FAST), emaSlow: int(EMA_SLOW), adxLength: int(ADX_LENGTH),
    adxTrend: num(ADX_TREND, 'ADX de tendance'), vwapSlopeBars: int(SLOPE_BARS), vwapSlopeAtr: num(SLOPE_ATR, 'Pente VWAP'),
    wDist: int(W_DIST), wInt: int(W_INT), wRej: int(W_REJ), wVol: int(W_VOL), wStruct: int(W_STRUCT), wDelta: int(W_DELTA),
    deltaExclude: !!DELTA_EXCLUDE,
    classWatch: int(CLASS_WATCH), classPotential: int(CLASS_POTENTIAL), classStrong: int(CLASS_STRONG), classHigh: int(CLASS_HIGH),
    signalMinScore: int(SIGNAL_MIN_SCORE), extMinLevel: LEVEL_INDEX[EXT_MIN] || 2,
    minRR: num(MIN_RR, 'R/R minimum'), cooldownBars: int(COOLDOWN), onePerExtension: !!ONE_PER_EXTENSION,
    showProvisional: !!SHOW_PROVISIONAL,
    levelsMode: LEVELS_MODE, levelBars: int(LEVEL_BARS), tp1Mode: TP1_MODE,
    labelStyle: LABEL_STYLE, showSetups: !!SHOW_SETUPS, showRejSignal: !!SHOW_REJ_SIGNAL, showFailed: !!SHOW_FAILED,
    maxShown: Math.max(1, Math.min(600, int(MAX_SHOWN))), bullColor: BULL_COLOR, bearColor: BEAR_COLOR,
    showDash: !!SHOW_DASH, dashPosition: DASH_POSITION, dashSize: int(DASH_SIZE), dashDetail: DASH_DETAIL,
    showStats: !!SHOW_STATS, statsPosition: STATS_POSITION, statsDetail: STATS_DETAIL,
    evalTarget: EVAL_TARGET, evalMaxBars: int(EVAL_MAX_BARS), evalSessionEnd: !!EVAL_SESSION_END,
    commission: num(COMMISSION, 'Commission'), slippageTicks: int(SLIPPAGE_TICKS),
    alertBand2: !!ALERT_BAND2, alertBand3: !!ALERT_BAND3, alertSetup: !!ALERT_SETUP,
    alertSignal: !!ALERT_SIGNAL, alertScore: !!ALERT_SCORE, alertScoreMin: int(ALERT_SCORE_MIN),
    alertRows: int(ALERT_ROWS), alertMarkers: !!ALERT_MARKERS,
    oscStyle: OSC_STYLE, oscColor: OSC_COLOR, scoreStyle: SCORE_STYLE,
    vwapColor: VWAP_COLOR, vwapWidth: int(VWAP_WIDTH), showVwap: !!SHOW_VWAP,
    bands: [
      { show: !!SHOW_B1, up: B1_UP, dn: B1_DN, width: int(B1_WIDTH), style: B1_STYLE },
      { show: !!SHOW_B2, up: B2_UP, dn: B2_DN, width: int(B2_WIDTH), style: B2_STYLE },
      { show: !!SHOW_B3, up: B3_UP, dn: B3_DN, width: int(B3_WIDTH), style: B3_STYLE },
    ],
    zoneColors: { upInner: ZONE_UP_INNER, upOuter: ZONE_UP_OUTER, dnInner: ZONE_DN_INNER, dnOuter: ZONE_DN_OUTER },
  };
  // Noms attendus par les fonctions communes (détection du rejet).
  P.zWeak = P.zStretch;
  P.rejVolMult = P.volHigh;

  if (SESSION === 'rth') { P.session = 'rth'; P.sessionStartMin = 9 * 60 + 30; P.sessionEndMin = 16 * 60; }
  else if (SESSION === 'custom') {
    P.session = 'custom';
    P.sessionStartMin = parseHHMM(CUSTOM_START, 'début de la fenêtre libre');
    P.sessionEndMin = parseHHMM(CUSTOM_END, 'fin de la fenêtre libre');
  } else { P.session = 'globex'; P.sessionStartMin = 18 * 60; P.sessionEndMin = 17 * 60; }

  if (!(P.m1 > 0 && P.m1 < P.m2 && P.m2 < P.m3)) {
    fail('les écarts-types des bandes doivent être croissants (bande 1 < bande 2 < bande 3).');
  }
  if (!(P.zStretch < P.zObos && P.zObos < P.zExtreme)) {
    fail('les seuils d’extension doivent être croissants (tension < surachat / survente < extrême).');
  }
  if (!(P.classWatch <= P.classPotential && P.classPotential <= P.classStrong && P.classStrong <= P.classHigh)) {
    fail('les seuils de classe du score doivent être croissants.');
  }
  if (!(P.rangeExp > 1 && P.volHigh > 1 && P.volClimax > 1)) fail('les multiples de taille et de volume doivent dépasser 1.');
  P.rejMult = REJ_BAND === '1' ? P.m1 : REJ_BAND === '3' ? P.m3 : P.m2;
  P.timeWindow = parseWindow(SIGNAL_WINDOW);

  // Instrument : le graphique fait foi ; le préréglage ne sert que de repli.
  const det = detectInstrument(ctx);
  const key = PRESET === 'auto' ? det.key : (PRESET === 'NQ' || PRESET === 'GC' ? PRESET : null);
  const pr = key ? PRESETS[key] : null;
  const micro = !!(pr && det.key === key && det.micro);
  const chartTick = +ctx.tickSize > 0 ? +ctx.tickSize : 0;
  const chartPv = +ctx.pointValue > 0 ? +ctx.pointValue : 0;
  P.instrument = {
    symbol: ctx.symbol ? String(ctx.symbol) : '',
    presetName: pr ? (micro ? 'M' : '') + pr.name + (PRESET === 'auto' ? ' (auto)' : '') : (PRESET === 'manual' ? 'manual' : 'generic'),
    tick: chartTick || (pr ? pr.tick : num(MANUAL_TICK, 'Taille du tick')),
    tickSource: chartTick ? 'chart' : (pr ? 'preset' : 'manual'),
    pointValue: chartPv || (pr ? (micro ? pr.microPointValue : pr.pointValue) : num(MANUAL_POINT_VALUE, 'Valeur du point')),
    pointValueSource: chartPv ? 'chart' : (pr ? 'preset' : 'manual'),
    stopBuffer: pr ? pr.stopBuffer : int(MANUAL_STOP_BUFFER),
    minStop: pr ? pr.minStop : Math.max(1, int(MANUAL_MIN_STOP)),
  };
  if (!(P.instrument.tick > 0)) fail('taille du tick invalide.');
  P.decimals = decimalsOf(P.instrument.tick);
  P.timeframe = ctx.timeframe ? String(ctx.timeframe) : '';
  P.timeframeMs = +ctx.timeframeMs > 0 ? +ctx.timeframeMs : 0;
  return P;
}

function detectInstrument(ctx) {
  const raw = String(ctx.symbol || '').toUpperCase().replace(/^.*:/, '').replace(/^[^A-Z]+/, '');
  const m = /^(MNQ|NQ|MGC|GC)/.exec(raw);
  if (m) return { key: m[1].slice(-2) === 'NQ' ? 'NQ' : 'GC', micro: m[1].charAt(0) === 'M' };
  const desc = String(ctx.description || '').toUpperCase();
  if (/NASDAQ/.test(desc)) return { key: 'NQ', micro: /MICRO/.test(desc) };
  if (/GOLD/.test(desc)) return { key: 'GC', micro: /MICRO/.test(desc) };
  return { key: null, micro: false };
}
function fail(msg) { throw new Error('ILIAN VWAP MR : ' + msg); }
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
function parseWindow(text) {
  const s = String(text || '').trim();
  if (!s) return null;
  const m = /^(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})$/.exec(s);
  if (!m) fail('plage horaire « ' + s + ' » invalide (format HH:MM-HH:MM).');
  return { start: parseHHMM(m[1], 'la plage horaire'), end: parseHHMM(m[2], 'la plage horaire') };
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
  if (!hasVolume) {
    fail('aucune bougie ne contient de volume : une VWAP pondérée par le volume est impossible ici.');
  }

  A.period = P.timeframeMs > 0 ? P.timeframeMs : inferPeriod(T);
  A.lastClosed = P.lastBar === 'clock' && Date.now() >= T[n - 1] + A.period;
  A.lastClosedIdx = A.lastClosed ? n - 1 : n - 2;

  computeSessionVwap(A, P);
  A.atr = seededAverage(trueRange(H, L, C, true), P.atrLength, 1 / P.atrLength);
  A.emaF = seededAverage(C, P.emaFast, 2 / (P.emaFast + 1));
  A.emaS = seededAverage(C, P.emaSlow, 2 / (P.emaSlow + 1));
  dmiPine(A, P.adxLength);
  A.volAvgPrev = rollingMeanPrev(V, P.volLength);

  // σ effectif : plancher en ATR pour que l'écart reste lisible en début de session.
  A.sigmaEff = nanArray(n);
  A.z = nanArray(n);
  for (let i = 0; i < n; i++) {
    if (!isFinite(A.sigma[i])) continue;
    const floor = A.atr[i] > 0 ? P.sigmaFloorAtr * A.atr[i] : 0;
    A.sigmaEff[i] = Math.max(A.sigma[i], floor);
    if (A.sigmaEff[i] > 0) A.z[i] = (C[i] - A.vwap[i]) / A.sigmaEff[i];
  }
  computeTrend(A, P);

  A.signals = []; A.setups = []; A.alerts = [];
  A.sides = [buildSide(A, P, 1), buildSide(A, P, -1)];
  A.sides[0].opp = A.sides[1]; A.sides[1].opp = A.sides[0];
  for (let i = 0; i < n; i++) {
    stepSide(A, P, A.sides[0], i);
    stepSide(A, P, A.sides[1], i);
  }
  A.stats = computeStats(A, P);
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

// ---- Heure de New York (règle US depuis 2007, sans dépendance) ----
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
function inWindow(utcMs, w) {
  const m = etMinutes(utcMs);
  return w.start <= w.end ? m >= w.start && m < w.end : m >= w.start || m < w.end;
}
function sessionBucket(utcMs) {
  const m = etMinutes(utcMs);
  if (m >= 18 * 60 || m < 3 * 60) return 'Asia';
  if (m < 9 * 60 + 30) return 'London';
  return 'New York';
}

// ---- Indicateurs techniques (formules de Pine Script, vérifiées par les tests) ----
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
function dmiPine(A, len) {
  const n = A.n, H = A.H, L = A.L;
  const pdm = nanArray(n), mdm = nanArray(n);
  for (let i = 1; i < n; i++) {
    const up = H[i] - H[i - 1], down = L[i - 1] - L[i];
    pdm[i] = up > down && up > 0 ? up : 0;
    mdm[i] = down > up && down > 0 ? down : 0;
  }
  const trur = seededAverage(trueRange(H, L, A.C, false), len, 1 / len);
  const rp = seededAverage(pdm, len, 1 / len), rm = seededAverage(mdm, len, 1 / len);
  A.diPlus = nanArray(n); A.diMinus = nanArray(n);
  const dx = nanArray(n);
  for (let i = 0; i < n; i++) {
    if (!(trur[i] > 0)) continue;
    const p = 100 * rp[i] / trur[i], m = 100 * rm[i] / trur[i];
    A.diPlus[i] = p; A.diMinus[i] = m;
    const s = p + m;
    dx[i] = Math.abs(p - m) / (s === 0 ? 1 : s);
  }
  const adx = seededAverage(dx, len, 1 / len);
  A.adx = nanArray(n);
  for (let i = 0; i < n; i++) if (isFinite(adx[i])) A.adx[i] = 100 * adx[i];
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

// ---- Filtre de tendance : u1 EMA rapide / lente, u2 pente de l'EMA rapide, u3 pente
// de la VWAP (en ATR), u4 ADX et sens des DI. Somme 4 = forte hausse (+2), >= 2 =
// hausse (+1), -4 = forte baisse (-2), <= -2 = baisse (-1), sinon range (0).
function computeTrend(A, P) {
  const n = A.n;
  A.slope = nanArray(n); A.phase = new Int8Array(n); A.trendReady = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    if (A.inSess[i] && isFinite(A.vwap[i]) && A.atr[i] > 0) {
      const j = Math.max(A.sessFirst[i], i - P.vwapSlopeBars);
      if (j < i && isFinite(A.vwap[j])) A.slope[i] = (A.vwap[i] - A.vwap[j]) / A.atr[i];
    }
    if (i < 3 || !isFinite(A.emaF[i]) || !isFinite(A.emaS[i]) || !isFinite(A.emaF[i - 3]) || !isFinite(A.adx[i])) continue;
    A.trendReady[i] = 1;
    const u1 = Math.sign(A.emaF[i] - A.emaS[i]);
    const u2 = Math.sign(A.emaF[i] - A.emaF[i - 3]);
    const sl = A.slope[i];
    const u3 = sl >= P.vwapSlopeAtr ? 1 : sl <= -P.vwapSlopeAtr ? -1 : 0;
    const u4 = A.adx[i] >= P.adxTrend ? Math.sign(A.diPlus[i] - A.diMinus[i]) : 0;
    const sum = u1 + u2 + u3 + u4;
    A.phase[i] = sum === 4 ? 2 : sum === -4 ? -2 : sum >= 2 ? 1 : sum <= -2 ? -1 : 0;
  }
}

// ---- Un côté = un sens d'extension. d = +1 : extension au-dessus de la VWAP,
// surachat, setup SELL. d = -1 : extension au-dessous, survente, setup BUY.
// Toutes les règles sont écrites une fois avec d et s'appliquent en miroir.
function buildSide(A, P, d) {
  const n = A.n, X = d > 0 ? A.H : A.L;
  const S = {
    d: d, side: d > 0 ? 'SELL' : 'BUY', X: X,
    zExt: nanArray(n), zC: nanArray(n), consec: new Int32Array(n),
    score: nanArray(n), pivots: [], lastComp: null, state: freshState(), opp: null,
  };
  for (let i = 0; i < n; i++) {
    const s = A.sigmaEff[i];
    if (!(s > 0) || !isFinite(A.vwap[i])) continue;
    S.zExt[i] = d * (X[i] - A.vwap[i]) / s;
    S.zC[i] = d * (A.C[i] - A.vwap[i]) / s;
    S.consec[i] = S.zC[i] >= P.zStretch ? (A.isStart[i] || i === 0 ? 1 : S.consec[i - 1] + 1) : 0;
  }
  // Pivots (sommets pour d = +1, creux pour d = -1). Un pivot en p n'est CONNU qu'à
  // partir de p + pivotRight : la recherche (latestPivot) respecte cette règle.
  const Lp = P.pivotLeft, Rp = P.pivotRight;
  for (let p = Lp; p + Rp < n; p++) {
    const x = d * X[p];
    let ok = true;
    for (let k = 1; k <= Lp && ok; k++) if (!(x > d * X[p - k])) ok = false;
    for (let k = 1; k <= Rp && ok; k++) if (!(x >= d * X[p + k])) ok = false;
    if (ok) S.pivots.push(p);
  }
  return S;
}

function freshState() {
  return {
    pending: null, lastSignal: null, lastSignalBar: -1e9, armed: true, inEpisode: false, episode: 0,
    epBand2: false, epBand3: false, epScore: false,
    status: 'NONE', statusBar: -1, statusText: '', liveStatus: false,
  };
}
function resetSession(st) {
  st.pending = null; st.armed = true; st.inEpisode = false;
  st.epBand2 = false; st.epBand3 = false; st.epScore = false;
}
function setStatus(st, status, i, text) { st.status = status; st.statusBar = i; st.statusText = text || ''; st.liveStatus = false; }

function latestPivot(S, maxP) {
  const a = S.pivots;
  let lo = 0, hi = a.length - 1, best = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (a[mid] <= maxP) { best = a[mid]; lo = mid + 1; } else hi = mid - 1;
  }
  return best;
}

// Niveau d'extension (écart de la mèche en σ) : 0 NEUTRAL, 1 STRETCHED,
// 2 OVERBOUGHT / OVERSOLD, 3 EXTREME.
function levelOf(z, P) {
  if (!(z >= P.zStretch)) return 0;
  if (z >= P.zExtreme) return 3;
  if (z >= P.zObos) return 2;
  return 1;
}
function zoneName(level, d) {
  if (level <= 0) return 'NEUTRAL';
  if (level === 1) return d > 0 ? 'STRETCHED UP' : 'STRETCHED DOWN';
  if (level === 2) return d > 0 ? 'OVERBOUGHT' : 'OVERSOLD';
  return d > 0 ? 'EXTREME OVERBOUGHT' : 'EXTREME OVERSOLD';
}
function classOf(score, P) {
  if (score >= P.classHigh) return 'HIGH CONFLUENCE';
  if (score >= P.classStrong) return 'STRONG SETUP';
  if (score >= P.classPotential) return 'POTENTIAL SETUP';
  if (score >= P.classWatch) return 'WATCH';
  return 'NO SETUP';
}

// ---- Bougie de rejet sur la bougie i (mèche à travers la bande, réintégration,
// pin bar, avalement ; le volume seul ne suffit pas) ----
function rejectionAt(A, P, S, i) {
  const d = S.d, X = S.X;
  const r = { band: false, reentry: false, pin: false, engulf: false, volume: false, any: false };
  if (!(S.zExt[i] >= P.zWeak)) return r;                 // la mèche doit au moins atteindre l'extension faible
  const band = A.vwap[i] + d * P.rejMult * A.sigma[i];
  r.band = d * (X[i] - band) >= 0 && d * (A.C[i] - band) < 0;
  if (i > A.sessFirst[i]) {
    const prevBand = A.vwap[i - 1] + d * P.rejMult * A.sigma[i - 1];
    r.reentry = isFinite(prevBand) && d * (A.C[i - 1] - prevBand) >= 0 && d * (A.C[i] - band) < 0;
  }
  const range = A.H[i] - A.L[i];
  if (range > 0 && range >= P.minPatternAtr * A.atr[i]) {
    const body = Math.abs(A.C[i] - A.O[i]);
    const wick = d > 0 ? A.H[i] - Math.max(A.O[i], A.C[i]) : Math.min(A.O[i], A.C[i]) - A.L[i];
    r.pin = wick >= P.pinWickPct / 100 * range && body <= P.pinBodyPct / 100 * range;
  }
  r.engulf = engulfingAt(A, P, d, i);
  r.volume = A.volAvgPrev[i] > 0 && A.V[i] >= P.rejVolMult * A.volAvgPrev[i];
  r.any = (P.useBandRej && r.band) || (P.useReentry && r.reentry) || (P.usePin && r.pin) || (P.useEngulf && r.engulf);
  return r;
}
function engulfingAt(A, P, d, i) {
  if (i < 1 || A.sessFirst[i] < 0 || i <= A.sessFirst[i]) return false;
  const o = A.O[i], c = A.C[i], po = A.O[i - 1], pc = A.C[i - 1];
  const range = A.H[i] - A.L[i];
  return d * (c - o) < 0 && d * (pc - po) > 0 && d * (o - pc) >= 0 && d * (c - po) <= 0 &&
    Math.abs(c - o) > Math.abs(pc - po) && range >= P.minPatternAtr * A.atr[i];
}
function extremeIndex(A, P, S, i) {
  const lo = Math.max(A.sessFirst[i], i - P.extLookback + 1);
  let e = i, best = -Infinity;
  for (let k = lo; k <= i; k++) if (S.zExt[k] >= best) { best = S.zExt[k]; e = k; }
  return e;
}

// ---- Bougie de retournement : confirme le rejet R à la bougie i ----
function confirmedAt(A, P, d, R, i) {
  if (i <= R) return false;
  if (P.confirm === 'close') return d * (A.C[i] - A.C[R]) < 0;
  if (P.confirm === 'reversal') {
    return d * (A.C[i] - A.O[i]) < 0 && d * (A.C[i] - (A.H[R] + A.L[R]) / 2) < 0;
  }
  return d * (A.C[i] - (d > 0 ? A.L[R] : A.H[R])) < 0;     // 'break'
}

// ---- Composantes du score, chacune de 0 à 1, pour le côté S à la bougie i ----
// e : extrême de l'extension ; R : bougie de rejet active (-1 si aucune).
function components(A, P, S, i, e, R, rf) {
  const d = S.d, X = S.X, C = A.C, atr = A.atr;
  const lo = A.sessFirst[i];
  const c = { e: e, R: R };

  // 1. Distance à la VWAP (écart de la mèche extrême, en σ)
  c.zx = S.zExt[e];
  c.level = levelOf(c.zx, P);
  c.dist = clamp01((c.zx - P.zStretch) / (P.zExtreme - P.zStretch));

  // 2. Intensité de l'extension : vitesse, durée, amplitude des bougies de la poussée
  const s0 = Math.max(lo, e - P.speedBars);
  c.speed = e > s0 && atr[e] > 0 ? d * (X[e] - C[s0]) / ((e - s0) * atr[e]) : 0;
  c.duration = Math.max(S.consec[e], e > lo ? S.consec[e - 1] : 0);
  const durScore = c.duration > P.consecMax ? 0 : clamp01(c.duration / P.consecMin);
  let rs = 0, rk = 0;
  for (let k = Math.max(lo, e - P.speedBars + 1); k <= e; k++) { rs += A.H[k] - A.L[k]; rk++; }
  c.expansion = rk > 0 && atr[e] > 0 ? rs / rk / atr[e] : 0;
  c.intensity = INT_PARTS.speed * clamp01(c.speed / P.speedFast) + INT_PARTS.duration * durScore +
    INT_PARTS.expansion * clamp01((c.expansion - 1) / (P.rangeExp - 1));

  // 3. Rejet du prix (éléments présents, normalisés sur les éléments activés)
  c.pf = { band: false, reentry: false, pattern: false };
  c.wick = 0; c.rejection = 0;
  if (R >= 0 && rf) {
    const range = A.H[R] - A.L[R];
    c.wick = range > 0 ? (d > 0 ? A.H[R] - Math.max(A.O[R], A.C[R]) : Math.min(A.O[R], A.C[R]) - A.L[R]) / range : 0;
    c.pf.band = rf.band;
    c.pf.reentry = rf.reentry;
    c.pf.pattern = (P.usePin && rf.pin) || (P.useEngulf && rf.engulf) || (P.useEngulf && i > R && engulfingAt(A, P, d, i));
    let sum = 0, max = 0;
    const add = function (enabled, w, x) { if (!enabled) return; max += w; sum += w * x; };
    add(P.useBandRej, REJ_PARTS.band, c.pf.band ? 1 : 0);
    add(P.useReentry, REJ_PARTS.reentry, c.pf.reentry ? 1 : 0);
    add(P.usePin || P.useEngulf, REJ_PARTS.pattern, c.pf.pattern ? 1 : 0);
    add(true, REJ_PARTS.wick, clamp01(c.wick / (P.pinWickPct / 100)));
    c.rejection = max > 0 ? Math.min(1, sum / max) : 0;
  }

  // 4. Volume : volume de la bougie de rejet, climax dans la poussée
  c.volRatio = R >= 0 && A.volAvgPrev[R] > 0 ? A.V[R] / A.volAvgPrev[R] : 0;
  c.volClimax = false;
  for (let k = s0; k <= e; k++) if (A.volAvgPrev[k] > 0 && A.V[k] >= P.volClimax * A.volAvgPrev[k]) { c.volClimax = true; break; }
  c.volume = VOL_PARTS.rejection * clamp01((c.volRatio - 1) / (P.volHigh - 1)) + VOL_PARTS.climax * (c.volClimax ? 1 : 0);

  // 5. Structure de marché
  //    balayage : l'extrême dépasse le dernier pivot du même côté, la clôture revient en deçà ;
  //    changement de structure : clôture au-delà du dernier pivot opposé de la poussée ;
  //    calage : aucun nouvel extrême depuis e.
  const p = latestPivot(S, Math.min(e - 1, i - P.pivotRight));
  c.pivot = p >= 0 && e - p <= P.structLookback ? p : -1;
  c.sweep = c.pivot >= 0 && d * X[e] > d * X[c.pivot] && d * C[i] < d * X[c.pivot];
  const Q = S.opp, q = latestPivot(Q, Math.min(e, i - P.pivotRight));
  c.shiftPivot = q >= 0 && e - q <= P.structLookback ? q : -1;
  c.shift = c.shiftPivot >= 0 && d * (C[i] - Q.X[c.shiftPivot]) < 0;
  let noNew = true;
  for (let k = e + 1; k <= i; k++) if (d * X[k] > d * X[e]) { noNew = false; break; }
  c.stall = noNew ? clamp01((i - e) / P.stallBars) : 0;
  c.structure = STRUCT_PARTS.sweep * (c.sweep ? 1 : 0) + STRUCT_PARTS.shift * (c.shift ? 1 : 0) + STRUCT_PARTS.stall * c.stall;

  // 6. Delta : indisponible (les scripts Hyperprop ne reçoivent ni bid/ask ni transactions)
  c.delta = null;

  // Filtre de tendance : contre-tendance = extension dans le sens de la tendance.
  c.phase = A.phase[i];
  const against = d * c.phase;
  c.against = against;
  c.blocked = P.trendMode === 'block' && (P.trendBlock === 'any' ? against >= 1 : against >= 2);
  c.penalty = P.trendMode === 'penalize' ? (against >= 2 ? P.penaltyStrong : against === 1 ? P.penaltyNormal : 0) : 0;
  return c;
}

// Score /100 normalisé sur les composantes disponibles, moins la pénalité de tendance.
function totalScore(c, P) {
  const mods = [[P.wDist, c.dist], [P.wInt, c.intensity], [P.wRej, c.rejection], [P.wVol, c.volume], [P.wStruct, c.structure]];
  let sum = 0, den = 0;
  for (let k = 0; k < mods.length; k++) if (mods[k][0] > 0) { sum += mods[k][0] * mods[k][1]; den += mods[k][0]; }
  if (!P.deltaExclude) den += P.wDelta;          // delta compté à 0 point
  const raw = den > 0 ? 100 * sum / den : 0;
  return Math.max(0, Math.round(raw - c.penalty));
}

// ---- Une bougie pour un côté : configuration, score, signal, alertes ----
function newSetup(A, i, d, live) {
  const s = { r: i, d: d, live: live, status: 'FORMING', end: -1, reason: '' };
  A.setups.push(s);
  return s;
}
function endPending(st, status, i, reason) {
  if (!st.pending) return;
  st.pending.setup.status = status; st.pending.setup.end = i; st.pending.setup.reason = reason || '';
  st.pending = null;
}

function stepSide(A, P, S, i) {
  const st = S.state, d = S.d, X = S.X;
  if (!A.inSess[i] || A.isStart[i]) {
    endPending(st, 'EXPIRED', i, 'session end');
    resetSession(st); st.lastSignal = null;
    if (!A.inSess[i]) return;
  }
  if (!isFinite(S.zExt[i]) || !A.trendReady[i] || !(A.atr[i] > 0)) return;
  const live = i === A.n - 1 && !A.lastClosed;
  const warm = (A.T[i] - A.sessStartUtc[i]) / MS_MINUTE >= P.minSessionMinutes && !A.partial[i];

  // 1. Début d'une extension (épisode)
  if (!st.inEpisode && S.zExt[i] >= P.zStretch) { st.inEpisode = true; st.episode++; }
  // 2. Stop du dernier signal touché : un nouveau setup redevient possible
  if (st.lastSignal && !st.lastSignal.stopSeen && d * (X[i] - st.lastSignal.stop) >= 0) {
    st.lastSignal.stopSeen = true; st.armed = true;
  }
  // 3. Configuration en formation : invalidée si l'extrême du rejet est dépassé, expirée après N bougies
  if (st.pending) {
    if (d * (X[i] - st.pending.ext) > 0) { setStatus(st, 'INVALIDATED', i); endPending(st, 'INVALIDATED', i, 'new extreme'); }
    else if (i - st.pending.r > P.confirmBars) { setStatus(st, 'EXPIRED', i); endPending(st, 'EXPIRED', i, 'no confirmation'); }
  }
  // 4. Rejet, extrême, score
  const rej = rejectionAt(A, P, S, i);
  const e = extremeIndex(A, P, S, i);
  let R = -1, rf = null, confirmNow = false;
  if (st.pending) { R = st.pending.r; rf = st.pending.flags; confirmNow = confirmedAt(A, P, d, R, i); }
  else if (rej.any) { R = i; rf = rej; }
  const comp = components(A, P, S, i, e, R, rf);
  comp.confirmNow = confirmNow;
  // Sans extension au-delà du seuil de tension, rien ne peut revenir vers la VWAP : score nul.
  const score = comp.level > 0 ? totalScore(comp, P) : 0;
  S.score[i] = score;
  if (i === A.n - 1) S.lastComp = comp;

  // 5. Décision
  let candidateR = -1, setup = null;
  if (P.confirm === 'none') {
    if (rej.any && comp.level >= P.extMinLevel) { candidateR = i; setup = newSetup(A, i, d, live); }
  } else if (st.pending && confirmNow) { candidateR = st.pending.r; setup = st.pending.setup; st.pending = null; }

  if (candidateR >= 0) {
    const v = evaluateCandidate(A, P, S, i, candidateR, comp, score, live);
    if (v.signal) A.signals.push(v.signal);
    if (live) {
      // Bougie en cours : rien n'est tranché avant sa clôture, la configuration reste en formation.
      setStatus(st, v.signal ? 'CONFIRMING' : 'FILTERED', i, v.signal ? '' : v.reason);
      st.liveStatus = true;
    } else if (v.signal) {
      setup.status = 'CONFIRMED'; setup.end = i;
      setStatus(st, 'CONFIRMED', i);
      st.lastSignal = v.signal; st.lastSignalBar = i; st.armed = false;
      if (P.alertSignal) pushAlert(A, i, d, 'SIGNAL', v.signal.side + ' confirmed · score ' + score, false);
    } else {
      setup.status = 'FILTERED'; setup.end = i; setup.reason = v.reason;
      setStatus(st, 'FILTERED', i, v.reason);
    }
  } else if (!st.pending && rej.any && P.confirm !== 'none' && comp.level >= P.extMinLevel) {
    st.pending = { r: i, ext: X[i], flags: rej, setup: newSetup(A, i, d, live) };
    setStatus(st, 'FORMING', i);
    if (warm && P.alertSetup) pushAlert(A, i, d, 'SETUP', S.side + ' setup forming · ' + zoneName(comp.level, d), live);
  }

  // 6. Alertes (une fois par extension ; réarmées au retour de la clôture sur la VWAP).
  //    Pas d'alerte de bande pendant l'échauffement de session : σ n'y a pas de sens.
  const vw = A.vwap[i], sg = A.sigma[i];
  const sign = d > 0 ? '+' : '−';
  if (warm && P.alertBand2 && !st.epBand2 && d * (X[i] - (vw + d * P.m2 * sg)) >= 0) {
    st.epBand2 = true; pushAlert(A, i, d, 'BAND2', sign + P.m2 + 'σ touched · ' + (d > 0 ? 'overbought' : 'oversold'), live);
  }
  if (warm && P.alertBand3 && !st.epBand3 && d * (X[i] - (vw + d * P.m3 * sg)) >= 0) {
    st.epBand3 = true; pushAlert(A, i, d, 'BAND3', sign + P.m3 + 'σ touched · extreme', live);
  }
  if (warm && P.alertScore && !st.epScore && st.inEpisode && score >= P.alertScoreMin) {
    st.epScore = true; pushAlert(A, i, d, 'SCORE', S.side + ' score ' + score + ' ≥ ' + P.alertScoreMin, live);
  }
  // 7. Fin de l'extension : clôture revenue sur la VWAP
  if (st.inEpisode && S.zC[i] <= 0) {
    st.inEpisode = false; st.armed = true;
    st.epBand2 = false; st.epBand3 = false; st.epScore = false;
  }
}

function pushAlert(A, i, d, type, text, live) {
  A.alerts.push({ i: i, d: d, type: type, text: text, live: live });
}

// Conditions obligatoires d'un signal, dans l'ordre ; la 1re non remplie est la raison du refus.
function evaluateCandidate(A, P, S, i, r, comp, score, live) {
  const st = S.state, d = S.d;
  if (A.partial[i]) return { reason: 'partial session' };
  if ((A.T[i] - A.sessStartUtc[i]) / MS_MINUTE < P.minSessionMinutes) return { reason: 'session warm-up' };
  if (P.timeWindow && !inWindow(A.T[i], P.timeWindow)) return { reason: 'outside time window' };
  if (comp.level < P.extMinLevel) return { reason: 'extension ' + zoneName(comp.level, d) };
  if (comp.blocked) return { reason: 'blocked by trend' };
  if (score < P.signalMinScore) return { reason: 'score ' + score + ' < ' + P.signalMinScore };
  if (P.onePerExtension && !st.armed) return { reason: 'already signaled in this extension' };
  if (i - st.lastSignalBar < P.cooldownBars) return { reason: 'cooldown' };
  const lv = tradeLevels(A, P, d, i, r);
  if (!lv) return { reason: 'no room to VWAP' };
  if (P.minRR > 0 && lv.rr2 < P.minRR) return { reason: 'R/R ' + lv.rr2.toFixed(2) + ' < ' + P.minRR };
  const sig = {
    i: i, d: d, side: S.side, r: r, e: comp.e, score: score, cls: classOf(score, P),
    level: comp.level, zx: comp.zx, comp: comp, provisional: live, bucket: sessionBucket(A.T[i]), time: A.T[i],
  };
  for (const k in lv) sig[k] = lv[k];
  return { signal: sig };
}

// ---- Niveaux du trade (affichés, jamais exécutés) ----
// Entrée = clôture de la bougie de signal. Invalidation = extrême du rejet + marge.
// TARGET 1 = bande intermédiaire ±1 (réglable : première bande vers la VWAP, ou
// mi-chemin), TARGET 2 = VWAP. Arrondis au tick du côté prudent.
function tradeLevels(A, P, d, i, r) {
  const tick = P.instrument.tick, X = d > 0 ? A.H : A.L;
  const entry = A.C[i], vw = A.vwap[i], sg = A.sigma[i];
  if (!(d * (entry - vw) > tick / 2)) return null;
  let ext = X[r];
  for (let k = r; k <= i; k++) if (d * X[k] > d * ext) ext = X[k];
  let stop = ext + d * P.instrument.stopBuffer * tick;
  if (d * (stop - entry) < P.instrument.minStop * tick) stop = entry + d * P.instrument.minStop * tick;
  stop = roundTick(stop, P, d);
  const tp2 = roundTick(vw, P, d);
  let tp1 = null, tp1Name = 'mid';
  if (P.tp1Mode !== 'mid' && sg > 0) {
    const ms = P.tp1Mode === 'next' ? [P.m3, P.m2, P.m1] : [P.m1];
    for (let k = 0; k < ms.length; k++) {
      const lvl = vw + d * ms[k] * sg;
      if (d * (entry - lvl) >= tick) { tp1 = lvl; tp1Name = 'band ' + (ms[k] === P.m1 ? 1 : ms[k] === P.m2 ? 2 : 3); break; }
    }
  }
  if (tp1 === null) tp1 = (entry + vw) / 2;
  tp1 = roundTick(tp1, P, d);
  const risk = d * (stop - entry);
  const rew = function (x) { return d * (entry - x); };
  if (!(risk > 0) || !(rew(tp2) > 0)) return null;
  if (!(rew(tp1) > 0)) { tp1 = tp2; tp1Name = 'VWAP'; }
  const ticks = function (x) { return Math.round(x / tick); };
  return {
    entry: entry, stop: stop, tp1: tp1, tp2: tp2, tp1Name: tp1Name, risk: risk,
    rr1: rew(tp1) / risk, rr2: rew(tp2) / risk,
    stopTicks: ticks(risk), tp1Ticks: ticks(rew(tp1)), tp2Ticks: ticks(rew(tp2)),
  };
}

function roundTick(x, P, d) {
  const t = P.instrument.tick;
  const q = d > 0 ? Math.ceil(x / t - 1e-9) : Math.floor(x / t + 1e-9);
  return +(q * t).toFixed(P.decimals);
}

// =============================================================================
//  STATISTIQUES (sans anticipation : seules les bougies closes APRÈS le signal comptent)
// =============================================================================
function computeStats(A, P) {
  const buckets = ['all', 'BUY', 'SELL', 'Asia', 'London', 'New York'];
  const st = { open: 0, from: A.T[0], to: A.T[A.n - 1] };
  for (let k = 0; k < buckets.length; k++) st[buckets[k]] = newAgg();
  for (let k = 0; k < A.signals.length; k++) {
    const s = A.signals[k];
    if (s.provisional) continue;
    const o = evaluateOutcome(A, P, s);
    s.outcome = o;
    if (o.status === 'open') { st.open++; continue; }
    addAgg(st.all, o); addAgg(st[s.side], o); addAgg(st[s.bucket], o);
  }
  return st;
}

// Une jambe : du signal jusqu'au stop, à l'objectif, à la fin de session ou au temps.
// Stop et objectif dans la même bougie : stop d'abord (hypothèse prudente). Écart
// d'ouverture au-delà du stop : sortie à l'ouverture.
function runLeg(A, P, s, from, stop, target, endBar) {
  const d = s.d, last = A.lastClosedIdx;
  const adv = d > 0 ? A.H : A.L, fav = d > 0 ? A.L : A.H;
  let j = from;
  for (; j <= last && j <= endBar; j++) {
    if (P.evalSessionEnd && (!A.inSess[j] || A.sessId[j] !== A.sessId[s.i])) return { how: 'session', j: j - 1, exit: A.C[j - 1] };
    if (d * (adv[j] - stop) >= 0) return { how: 'stop', j: j, exit: d > 0 ? Math.max(stop, A.O[j]) : Math.min(stop, A.O[j]) };
    if (d * (target - fav[j]) >= 0) return { how: 'target', j: j, exit: target };
  }
  if (j > endBar) return { how: 'time', j: endBar, exit: A.C[endBar] };
  return null;   // pas encore résolu sur les bougies closes
}

function evaluateOutcome(A, P, s) {
  const d = s.d, endBar = s.i + P.evalMaxBars;
  let legs;
  if (P.evalTarget === 'split') {
    const a = runLeg(A, P, s, s.i + 1, s.stop, s.tp1, endBar);
    if (!a) return { status: 'open' };
    let b;
    if (a.how !== 'target') b = a;
    else {
      // Après TARGET 1 : stop ramené au prix d'entrée pour la seconde moitié.
      const fav = d > 0 ? A.L : A.H;
      if (d * (s.tp2 - fav[a.j]) >= 0) b = { how: 'target', j: a.j, exit: s.tp2 };
      else b = runLeg(A, P, s, a.j + 1, s.entry, s.tp2, endBar);
      if (!b) return { status: 'open' };
    }
    legs = [a, b];
  } else {
    const a = runLeg(A, P, s, s.i + 1, s.stop, P.evalTarget === 'tp1' ? s.tp1 : s.tp2, endBar);
    if (!a) return { status: 'open' };
    legs = [a];
  }
  let pts = 0;
  for (let k = 0; k < legs.length; k++) pts += d * (s.entry - legs[k].exit) / legs.length;
  const last = legs[legs.length - 1];
  const tickValue = P.instrument.tick * P.instrument.pointValue;
  const net = pts * P.instrument.pointValue - P.commission - 2 * P.slippageTicks * tickValue;
  return { status: last.how, exitIdx: last.j, exit: last.exit, legs: legs, pts: pts, r: pts / s.risk, net: net };
}

function newAgg() {
  return { n: 0, wins: 0, sumR: 0, sumPts: 0, gw: 0, gl: 0, cumR: 0, peakR: 0, ddR: 0,
    winsNet: 0, sumNet: 0, gwNet: 0, glNet: 0, cumNet: 0, peakNet: 0, ddNet: 0 };
}
function addAgg(a, o) {
  a.n++;
  if (o.pts > 0) { a.wins++; a.gw += o.pts; } else a.gl -= o.pts;
  a.sumR += o.r; a.sumPts += o.pts;
  a.cumR += o.r; if (a.cumR > a.peakR) a.peakR = a.cumR; if (a.peakR - a.cumR > a.ddR) a.ddR = a.peakR - a.cumR;
  if (o.net > 0) { a.winsNet++; a.gwNet += o.net; } else a.glNet -= o.net;
  a.sumNet += o.net;
  a.cumNet += o.net; if (a.cumNet > a.peakNet) a.peakNet = a.cumNet; if (a.peakNet - a.cumNet > a.ddNet) a.ddNet = a.peakNet - a.cumNet;
}
function profitFactor(gw, gl) { return gl > 0 ? gw / gl : gw > 0 ? Infinity : NaN; }

// =============================================================================
//  AFFICHAGE : GRAPHIQUE
// =============================================================================
function buildOverlay(A, P) {
  const out = { plots: buildBandPlots(A, P), boxes: buildZones(A, P), markers: [], labels: [], lines: [], tables: [] };
  const shown = A.signals.filter(function (s) { return !s.provisional || P.showProvisional; }).slice(-P.maxShown);

  // Configurations : en formation (SETUP), rejet d'un signal confirmé, échouées.
  const forming = [], done = [], failed = [];
  for (let k = 0; k < A.setups.length; k++) {
    const s = A.setups[k];
    if (s.status === 'FORMING') forming.push(s);
    else if (s.status === 'CONFIRMED') done.push(s);
    else failed.push(s);
  }
  if (P.showRejSignal) {
    const list = done.slice(-P.maxShown);
    for (let k = 0; k < list.length; k++) {
      const s = list[k];
      if (P.confirm === 'none') continue;   // le signal est sur la bougie de rejet elle-même
      out.markers.push({ x: s.r, y: s.d > 0 ? 'above' : 'below', shape: s.d > 0 ? 'triangle-down' : 'triangle-up',
        color: fade(s.d > 0 ? P.bearColor : P.bullColor, 0.55) });
    }
  }
  if (P.showFailed) {
    const list = failed.slice(-P.maxShown);
    for (let k = 0; k < list.length; k++) {
      const s = list[k];
      out.markers.push({ x: s.r, y: s.d > 0 ? 'above' : 'below', shape: 'circle', color: 'rgba(158,158,158,0.7)',
        text: s.status === 'INVALIDATED' ? 'INVALID' : s.status === 'EXPIRED' ? 'EXPIRED' : 'FILTERED', textColor: '#9E9E9E' });
    }
  }
  if (P.showSetups && P.confirm !== 'none') {   // sans confirmation, le signal est sur la bougie de rejet
    for (let k = 0; k < forming.length; k++) {
      const s = forming[k];
      const col = s.d > 0 ? P.bearColor : P.bullColor;
      out.markers.push({ x: s.r, y: s.d > 0 ? 'above' : 'below', shape: s.d > 0 ? 'triangle-down' : 'triangle-up',
        color: fade(col, s.live ? 0.35 : 0.6),
        text: (s.d > 0 ? 'SELL' : 'BUY') + ' SETUP ' + (A.n - 1 - s.r) + '/' + P.confirmBars + (s.live ? ' ?' : ''), textColor: fade(col, 0.95) });
    }
  }
  if (P.alertMarkers) {
    const al = A.alerts.slice(-200);
    for (let k = 0; k < al.length; k++) {
      out.markers.push({ x: al[k].i, y: al[k].d > 0 ? 'above' : 'below', shape: 'square',
        color: 'rgba(255,183,77,0.85)', text: al[k].type, textColor: WARN });
    }
  }

  for (let k = 0; k < shown.length; k++) {
    const s = shown[k];
    let text = s.side;
    if (P.labelStyle !== 'minimal') text += ' ' + s.score;
    if (P.labelStyle === 'full') text += ' · ' + s.cls;
    if (s.provisional) text += ' ?';
    const col = s.d > 0 ? P.bearColor : P.bullColor;
    out.labels.push({
      x: s.i, y: s.d > 0 ? A.H[s.i] : A.L[s.i], text: text,
      color: s.provisional ? fade(col, 0.4) : col, textColor: '#FFFFFF', anchor: s.d > 0 ? 'up' : 'down', size: 11,
    });
  }

  if (P.levelsMode !== 'off' && shown.length) {
    const chosen = P.levelsMode === 'all' ? shown.slice(-20) : shown.slice(-1);
    for (let k = 0; k < chosen.length; k++) drawLevels(out, A, P, chosen[k], k === chosen.length - 1);
  }
  if (P.showDash) out.tables.push(buildDashboard(A, P));
  if (P.showStats) out.tables.push(buildStatsTable(A, P));
  return out;
}

function showBar(A, P, i) {
  return A.inSess[i] === 1 && !(P.hidePartial && A.partial[i]) && !(P.hideConnector && A.isStart[i]);
}

function buildBandPlots(A, P) {
  const n = A.n, plots = [];
  const specs = [];
  if (P.showVwap) specs.push({ title: 'VWAP', mult: 0, color: P.vwapColor, width: P.vwapWidth, style: 'line' });
  const ms = [P.m1, P.m2, P.m3];
  for (let k = 0; k < 3; k++) {
    const b = P.bands[k];
    if (!b.show) continue;
    specs.push({ title: 'VWAP +' + ms[k] + 'σ', mult: ms[k], color: b.up, width: b.width, style: b.style });
    specs.push({ title: 'VWAP −' + ms[k] + 'σ', mult: -ms[k], color: b.dn, width: b.width, style: b.style });
  }
  for (let k = 0; k < specs.length; k++) {
    const sp = specs[k];
    const values = new Array(n);
    for (let i = 0; i < n; i++) {
      const v = A.vwap[i] + sp.mult * A.sigma[i];
      values[i] = showBar(A, P, i) && isFinite(v) ? v : null;
    }
    plots.push({ title: sp.title, values: values, color: sp.color, width: sp.width, style: sp.style });
  }
  return plots;
}

// Hyperprop ne remplit pas entre deux courbes : une boîte translucide par bougie et par
// zone, de la plus récente à la plus ancienne (la limite de 2000 boîtes visibles garde
// ainsi les plus récentes).
function buildZones(A, P) {
  const boxes = [];
  if (P.zones === 'off' || P.zoneBars <= 0) return boxes;
  const stop = Math.max(0, A.n - P.zoneBars);
  const none = 'rgba(0,0,0,0)', zc = P.zoneColors;
  for (let i = A.n - 1; i >= stop; i--) {
    if (!showBar(A, P, i) || !(A.sigma[i] > 0)) continue;
    const vw = A.vwap[i], sg = A.sigma[i];
    const x1 = i - 0.5, x2 = i + 0.5;
    boxes.push({ x1: x1, x2: x2, y1: vw + P.m3 * sg, y2: vw + P.m2 * sg, bg: zc.upOuter, border: none, borderWidth: 0 });
    boxes.push({ x1: x1, x2: x2, y1: vw - P.m2 * sg, y2: vw - P.m3 * sg, bg: zc.dnOuter, border: none, borderWidth: 0 });
    if (P.zones === 'all') {
      boxes.push({ x1: x1, x2: x2, y1: vw + P.m2 * sg, y2: vw + P.m1 * sg, bg: zc.upInner, border: none, borderWidth: 0 });
      boxes.push({ x1: x1, x2: x2, y1: vw - P.m1 * sg, y2: vw - P.m2 * sg, bg: zc.dnInner, border: none, borderWidth: 0 });
    }
  }
  return boxes;
}

function drawLevels(out, A, P, s, withLabels) {
  const o = s.outcome;
  const resolved = o && o.status !== 'open' && o.exitIdx !== undefined;
  const x1 = s.i;
  const x2 = resolved ? Math.max(o.exitIdx, s.i + 1) : Math.max(s.i + P.levelBars, A.n - 1 + 5);
  const fp = function (x) { return fmtPrice(x, P); };
  const items = [
    { y: s.entry, color: '#90A4AE', style: 'dashed', text: 'ENTRY ' + fp(s.entry) },
    { y: s.stop, color: '#EF5350', style: 'solid', text: 'STOP ' + fp(s.stop) + ' · ' + s.stopTicks + 't' },
    { y: s.tp1, color: '#4DB6AC', style: 'dashed', text: 'T1 ' + s.tp1Name + ' ' + fp(s.tp1) + ' · ' + s.tp1Ticks + 't · ' + s.rr1.toFixed(2) + 'R' },
    { y: s.tp2, color: '#26A69A', style: 'solid', text: 'T2 VWAP ' + fp(s.tp2) + ' · ' + s.tp2Ticks + 't · ' + s.rr2.toFixed(2) + 'R' },
  ];
  for (let k = 0; k < items.length; k++) {
    const it = items[k];
    out.lines.push({ x1: x1, y1: it.y, x2: x2, y2: it.y, color: it.color, width: 1, style: it.style });
    if (withLabels) out.labels.push({ x: x2, y: it.y, text: it.text, color: 'rgba(20,24,32,0.85)', textColor: it.color, anchor: 'right', size: 10 });
  }
}

// =============================================================================
//  TABLEAU DE BORD
// =============================================================================
function buildDashboard(A, P) {
  const n = A.n, i = n - 1;
  const sell = A.sides[0], buy = A.sides[1];
  const rows = [];
  const row = function (label, value, color) { rows.push([{ text: label, color: DASH_MUTED }, { text: value, color: color || DASH_TEXT }]); };
  rows.push([{ text: 'ILIAN VWAP MR PRO', color: DASH_TITLE }, { text: 'v' + VERSION, color: DASH_MUTED, align: 'right' }]);

  const tf = P.timeframe || fmtPeriod(A.period);
  const validated = A.period === 60000 || A.period === 300000;
  const inS = A.inSess[i] === 1;
  const sessName = P.session === 'globex' ? 'Globex' : P.session === 'rth' ? 'RTH' : hhmm(P.sessionStartMin) + '–' + hhmm(P.sessionEndMin);
  let market = (P.instrument.symbol || P.instrument.presetName) + ' · ' + tf + (validated ? '' : ' (not validated)');
  market += ' · ' + (inS ? sessName + ' ' + sessionBucket(A.T[i]) : 'out of session');
  if (inS && A.partial[i]) market += ' · partial';
  else if (inS && (A.T[i] - A.sessStartUtc[i]) / MS_MINUTE < P.minSessionMinutes) market += ' · warm-up';
  row('Market', market, validated && inS ? DASH_TEXT : WARN);

  const vw = A.vwap[i], z = A.z[i];
  row('VWAP', isFinite(vw) ? fmtPrice(vw, P) : '—');
  if (isFinite(z)) {
    const tk = Math.round((A.C[i] - vw) / P.instrument.tick);
    const d = z >= 0 ? 1 : -1, lv = levelOf(Math.abs(z), P);
    const col = lv >= 2 ? (d > 0 ? P.bearColor : P.bullColor) : lv === 1 ? WARN : DASH_TEXT;
    row('Deviation', signed(z, 2) + 'σ · ' + (tk >= 0 ? '+' : '−') + Math.abs(tk) + 't', col);
    row('Zone', zoneName(lv, d), col);
  } else { row('Deviation', '—'); row('Zone', '—', DASH_MUTED); }

  const phaseTxt = ['STRONG DOWNTREND', 'DOWNTREND', 'RANGE', 'UPTREND', 'STRONG UPTREND'][A.phase[i] + 2];
  const filt = P.trendMode === 'block' ? ' · block ' + P.trendBlock : P.trendMode === 'penalize' ? ' · penalize' : ' · filter off';
  row('Trend', A.trendReady[i] ? phaseTxt + filt : 'warming up', Math.abs(A.phase[i]) === 2 ? WARN : DASH_TEXT);

  row('Setup', setupText(A, P), DASH_TEXT);

  // Conviction : côté dont l'extension est la plus forte à la dernière bougie
  const cs = sell.lastComp, cb = buy.lastComp;
  const act = cs && cb ? (cs.zx >= cb.zx ? 0 : 1) : cs ? 0 : cb ? 1 : -1;
  const S = act >= 0 ? A.sides[act] : null, c = S ? S.lastComp : null;
  const sc = S ? S.score[i] : NaN;
  if (S && isFinite(sc)) row('Conviction', S.side + ' ' + sc + ' · ' + classOf(sc, P), scoreColor(sc, P, S.d > 0 ? P.bearColor : P.bullColor));
  else row('Conviction', '—', DASH_MUTED);
  if (P.dashDetail === 'full' && c) {
    const p100 = function (x) { return Math.round(100 * clamp01(x)); };
    row('Breakdown', 'Dist ' + p100(c.dist) + ' · Int ' + p100(c.intensity) + ' · Rej ' + p100(c.rejection) +
      ' · Vol ' + p100(c.volume) + ' · Str ' + p100(c.structure) + (c.penalty ? ' · trend −' + c.penalty : ''));
    row('Volume', c.R >= 0 ? c.volRatio.toFixed(1) + '× avg on rejection' + (c.volClimax ? ' · climax' : '') : (c.volClimax ? 'climax in push' : '—'));
    row('Structure', (c.sweep ? 'sweep ' : '') + (c.shift ? 'shift ' : '') + (c.stall > 0 ? 'stall ' + pct(c.stall) : '') || 'none');
    row('ADX', isFinite(A.adx[i]) ? A.adx[i].toFixed(1) + ' · +DI ' + A.diPlus[i].toFixed(0) + ' / −DI ' + A.diMinus[i].toFixed(0) : '—');
  }
  row('Delta', 'N/A · no bid/ask in Hyperprop' + (P.deltaExclude ? '' : ' · 0 pts'), WARN);

  // Signal : provisoire sur la bougie en cours, sinon dernier signal encore actif, sinon WAIT
  const lastSig = A.signals.length ? A.signals[A.signals.length - 1] : null;
  let sig = null, sigTxt = 'WAIT', sigCol = DASH_MUTED;
  if (lastSig && lastSig.provisional && P.showProvisional) {
    sig = lastSig; sigTxt = lastSig.side + ' ? · provisional (bar not closed)';
    sigCol = fade(lastSig.d > 0 ? P.bearColor : P.bullColor, 0.8);
  } else {
    const conf = lastConfirmed(A);
    if (conf && conf.outcome && conf.outcome.status === 'open') {
      sig = conf; sigTxt = conf.side + ' ' + conf.score + ' · confirmed ' + (i - conf.i) + ' bar(s) ago';
      sigCol = conf.d > 0 ? P.bearColor : P.bullColor;
    }
  }
  row('Signal', sigTxt, sigCol);
  if (sig) {
    row('Entry / Stop', fmtPrice(sig.entry, P) + ' / ' + fmtPrice(sig.stop, P) + ' · ' + sig.stopTicks + 't');
    row('Target 1', fmtPrice(sig.tp1, P) + ' (' + sig.tp1Name + ') · ' + sig.tp1Ticks + 't · ' + sig.rr1.toFixed(2) + 'R');
    row('Target 2', fmtPrice(sig.tp2, P) + ' (VWAP) · ' + sig.tp2Ticks + 't · ' + sig.rr2.toFixed(2) + 'R');
  }
  if (P.alertRows > 0) {
    const al = A.alerts.slice(-P.alertRows).reverse();
    if (!al.length) row('Alerts', 'none', DASH_MUTED);
    for (let k = 0; k < al.length; k++) {
      const a = al[k];
      row(k === 0 ? 'Alerts' : '', a.text + ' · ' + hhmm(etMinutes(A.T[a.i])) + ' NY' + (a.live ? ' (live)' : ''),
        fade(a.d > 0 ? P.bearColor : P.bullColor, 0.9));
    }
  }
  return { position: P.dashPosition, cells: rows, bg: DASH_BG, border: DASH_BORDER, textColor: DASH_TEXT, size: P.dashSize, align: 'left' };
}

function setupText(A, P) {
  const i = A.n - 1, parts = [];
  for (let k = 0; k < 2; k++) {
    const S = A.sides[k], st = S.state;
    if (st.pending) parts.push(S.side + ' FORMING ' + (i - st.pending.r) + '/' + P.confirmBars);
    else if (st.status !== 'NONE' && st.statusBar >= i - 3) {
      parts.push(S.side + ' ' + st.status + (st.liveStatus ? ' ?' : '') + (st.status === 'FILTERED' ? ': ' + st.statusText : ''));
    }
  }
  return parts.length ? parts.join(' · ') : '—';
}

function lastConfirmed(A) {
  for (let k = A.signals.length - 1; k >= 0; k--) if (!A.signals[k].provisional) return A.signals[k];
  return null;
}

function scoreColor(s, P, sideColor) {
  if (!isFinite(s)) return DASH_MUTED;
  if (s >= P.classHigh) return '#FFD54F';
  if (s >= P.classStrong) return sideColor;
  if (s >= P.classPotential) return '#4FC3F7';
  if (s >= P.classWatch) return WARN;
  return DASH_MUTED;
}

function buildStatsTable(A, P) {
  const st = A.stats;
  const cells = [
    [{ text: 'STATS', color: DASH_TITLE }, { text: 'N', color: DASH_MUTED }, { text: 'Win %', color: DASH_MUTED },
      { text: 'PF', color: DASH_MUTED }, { text: 'Exp. R', color: DASH_MUTED }, { text: 'Max DD R', color: DASH_MUTED }],
  ];
  const line = function (name, a) {
    cells.push([{ text: name, color: DASH_MUTED }, String(a.n), a.n ? (100 * a.wins / a.n).toFixed(1) : '—',
      fmtPF(profitFactor(a.gw, a.gl)), a.n ? signed(a.sumR / a.n, 2) : '—', a.n ? '−' + a.ddR.toFixed(2) : '—']);
  };
  line('All', st.all); line('BUY', st.BUY); line('SELL', st.SELL);
  if (P.statsDetail === 'full') { line('Asia', st.Asia); line('London', st.London); line('New York', st['New York']); }
  const a = st.all;
  cells.push([{ text: 'Net $', color: DASH_TITLE }, String(a.n), a.n ? (100 * a.winsNet / a.n).toFixed(1) : '—',
    fmtPF(profitFactor(a.gwNet, a.glNet)), a.n ? money(a.sumNet / a.n) : '—', a.n ? money(-a.ddNet) : '—']);
  const target = P.evalTarget === 'split' ? '½ T1 + ½ T2 (BE)' : P.evalTarget === 'tp1' ? 'T1' : 'T2';
  cells.push([{ text: target + ' · max ' + P.evalMaxBars + ' bars · open ' + st.open, color: DASH_MUTED }, '', '', '', '', '']);
  if (P.statsDetail === 'full') {
    cells.push([{ text: 'Costs $' + P.commission + ' RT + ' + P.slippageTicks + 't/side · $' + P.instrument.pointValue + '/pt (' + P.instrument.pointValueSource + ')', color: DASH_MUTED }, '', '', '', '', '']);
  }
  cells.push([{ text: fmtDate(st.from) + ' → ' + fmtDate(st.to), color: DASH_MUTED }, '', '', '', '', '']);
  return { position: P.statsPosition, cells: cells, bg: DASH_BG, border: DASH_BORDER, textColor: DASH_TEXT, size: Math.max(7, P.dashSize - 1), align: 'right' };
}

// =============================================================================
//  VOLETS SÉPARÉS
// =============================================================================
// Écart à la VWAP en σ : zones de surachat / survente, repères des configurations
// et des signaux à la même bougie que sur le graphique.
function buildOscillator(A, P) {
  const n = A.n, values = new Array(n);
  for (let i = 0; i < n; i++) {
    const ok = A.inSess[i] === 1 && !(P.hidePartial && A.partial[i]);
    values[i] = ok && isFinite(A.z[i]) ? A.z[i] : null;
  }
  const hist = P.oscStyle === 'histogram';
  const plots = [{ title: 'VWAP deviation (σ)', values: values, color: hist ? fade(P.bearColor, 0.75) : P.oscColor, width: hist ? 1 : 2,
    style: hist ? 'histogram' : 'line', negativeColor: fade(P.bullColor, 0.75) }];
  const zc = P.zoneColors, x2 = n + 50;
  const boxes = [
    { x1: -1, x2: x2, y1: P.zObos, y2: P.zExtreme, bg: zc.upOuter, border: 'rgba(0,0,0,0)', borderWidth: 0 },
    { x1: -1, x2: x2, y1: P.zExtreme, y2: P.zExtreme + 2, bg: fade(P.bearColor, 0.30), border: 'rgba(0,0,0,0)', borderWidth: 0 },
    { x1: -1, x2: x2, y1: -P.zObos, y2: -P.zExtreme, bg: zc.dnOuter, border: 'rgba(0,0,0,0)', borderWidth: 0 },
    { x1: -1, x2: x2, y1: -P.zExtreme, y2: -P.zExtreme - 2, bg: fade(P.bullColor, 0.30), border: 'rgba(0,0,0,0)', borderWidth: 0 },
  ];
  const markers = [];
  const shown = A.signals.filter(function (s) { return !s.provisional || P.showProvisional; }).slice(-P.maxShown);
  for (let k = 0; k < shown.length; k++) {
    const s = shown[k];
    markers.push({ x: s.i, y: isFinite(A.z[s.i]) ? A.z[s.i] : 0, shape: s.d > 0 ? 'triangle-down' : 'triangle-up',
      color: fade(s.d > 0 ? P.bearColor : P.bullColor, s.provisional ? 0.4 : 1), text: s.side + (s.provisional ? ' ?' : '') });
  }
  const i = n - 1, z = A.z[i];
  const lv = isFinite(z) ? levelOf(Math.abs(z), P) : -1;
  return {
    plots: plots, boxes: boxes, markers: markers,
    guides: [0, P.zStretch, -P.zStretch, P.zObos, -P.zObos, P.zExtreme, -P.zExtreme], decimals: 2,
    tables: [{
      position: 'top-left', bg: DASH_BG, border: DASH_BORDER, textColor: DASH_TEXT, size: Math.max(7, P.dashSize - 1),
      cells: [[{ text: 'VWAP deviation', color: DASH_MUTED }, isFinite(z) ? signed(z, 2) + 'σ · ' + zoneName(lv, z >= 0 ? 1 : -1) : '—']],
    }],
  };
}

function buildScorePane(A, P) {
  const n = A.n, sell = A.sides[0], buy = A.sides[1];
  const mirror = P.scoreStyle === 'mirror';
  const vb = new Array(n), vs = new Array(n);
  for (let i = 0; i < n; i++) {
    const ok = A.inSess[i] === 1 && !(P.hidePartial && A.partial[i]);
    vb[i] = ok && isFinite(buy.score[i]) ? buy.score[i] : null;
    vs[i] = ok && isFinite(sell.score[i]) ? (mirror ? -sell.score[i] : sell.score[i]) : null;
  }
  const plots = [
    { title: 'BUY conviction', values: vb, color: P.bullColor, width: 2, style: mirror ? 'histogram' : 'line' },
    { title: 'SELL conviction', values: vs, color: P.bearColor, width: 2, style: mirror ? 'histogram' : 'line', negativeColor: P.bearColor },
  ];
  const markers = [];
  const shown = A.signals.filter(function (s) { return !s.provisional || P.showProvisional; }).slice(-P.maxShown);
  for (let k = 0; k < shown.length; k++) {
    const s = shown[k];
    markers.push({ x: s.i, y: s.d > 0 && mirror ? -s.score : s.score, shape: s.d > 0 ? 'triangle-down' : 'triangle-up',
      color: fade(s.d > 0 ? P.bearColor : P.bullColor, s.provisional ? 0.4 : 1), text: s.side + (s.provisional ? ' ?' : '') });
  }
  const i = n - 1, sb = buy.score[i], ss = sell.score[i];
  return {
    plots: plots, markers: markers,
    range: mirror ? { min: -100, max: 100 } : { min: 0, max: 100 },
    guides: mirror ? [P.signalMinScore, -P.signalMinScore] : [P.classWatch, P.classPotential, P.classStrong, P.classHigh],
    decimals: 0,
    tables: [{
      position: 'top-left', bg: DASH_BG, border: DASH_BORDER, textColor: DASH_TEXT, size: Math.max(7, P.dashSize - 1),
      cells: [
        [{ text: 'BUY', color: P.bullColor }, isFinite(sb) ? sb + ' · ' + classOf(sb, P) : '—'],
        [{ text: 'SELL', color: P.bearColor }, isFinite(ss) ? ss + ' · ' + classOf(ss, P) : '—'],
        [{ text: 'Delta', color: DASH_MUTED }, { text: 'N/A in Hyperprop', color: WARN }],
      ],
    }],
  };
}

// =============================================================================
//  FORMATAGE
// =============================================================================
function fmtPrice(x, P) { return x === null || !isFinite(x) ? '—' : x.toFixed(P.decimals); }
function pct(x) { return Math.round(100 * clamp01(x)) + '%'; }
function signed(x, d) { return (x >= 0 ? '+' : '−') + Math.abs(x).toFixed(d); }
function money(x) { return (x >= 0 ? '+$' : '−$') + Math.abs(x).toFixed(Math.abs(x) >= 100 ? 0 : 1); }
function fmtPF(x) { return x === Infinity ? '∞' : isFinite(x) ? x.toFixed(2) : '—'; }
function hhmm(min) { const m = Math.round(min) % 1440; return pad2(Math.floor(m / 60)) + ':' + pad2(m % 60); }
function pad2(x) { return (x < 10 ? '0' : '') + x; }
function fmtPeriod(ms) {
  if (ms % 3600000 === 0) return ms / 3600000 + 'h';
  if (ms % 60000 === 0) return ms / 60000 + 'm';
  return Math.round(ms / 1000) + 's';
}
function fmtDate(utcMs) {
  const et = utcMs + usEasternOffsetMinutes(utcMs) * MS_MINUTE;
  const dt = new Date(et);
  return dt.getUTCFullYear() + '-' + pad2(dt.getUTCMonth() + 1) + '-' + pad2(dt.getUTCDate()) + ' ' + pad2(dt.getUTCHours()) + ':' + pad2(dt.getUTCMinutes());
}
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
