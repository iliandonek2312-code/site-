// =============================================================================
//  ILIAN EXTENSION & EXHAUSTION PRO  —  Hyperprop Script  —  v1.0.0
//  Marchés : NQ / MNQ et GC / MGC.  Unités de temps validées : 1 min et 5 min.
//
//  Indicateur natif Hyperprop : JavaScript selon le contrat documenté sur
//  docs.hyperprop.com/indicators (réglages input.*, compute(bars, inputs, hp,
//  chart), bougies { time: Date, o, h, l, c, v }). Aucun logiciel tiers, aucun
//  NinjaScript, aucun ordre envoyé.
//
//  MODULES
//    VWAP de session pondérée par le volume, bandes ±1 / ±2 / ±3 σ, zones colorées
//    Extension statistique   : écart en σ, vitesse, durée -> faible / modérée / forte / extrême
//    Épuisement du prix      : rejet de bande, réintégration, pin bar, avalement,
//                              volume du rejet, clôture de confirmation
//    Épuisement du momentum  : perte d'impulsion, corps qui rétrécissent, bougie contraire
//    RSI                     : niveau, divergence, retournement
//    Épuisement volatilité   : bougie climax (taille / volume) puis contraction
//    Continuation ratée      : dépassement du dernier sommet / creux puis retour, absence de nouvel extrême
//    Filtre de tendance      : EMA 20 / 50, ADX, pente de la VWAP (pénalise ou bloque)
//    Order Flow              : MODULE UNAVAILABLE (les scripts ne reçoivent ni bid/ask
//                              ni transactions) : 0 point, exclu du total par défaut
//    Scores haussier et baissier /100, classes NO SETUP ... HIGH CONFLUENCE
//    Signaux BUY / SELL / WAIT à la clôture ; signal provisoire sur la bougie en cours
//    Objectifs TP1 / TP2 (VWAP) / TP3, invalidation, distances en ticks, R/R
//    Tableau de bord, alertes affichées, statistiques sans anticipation
//
//  GARANTIES
//    - La décision prise sur la bougie i n'utilise que les bougies 0..i.
//    - La dernière bougie est considérée EN COURS : ce qui s'y affiche est provisoire.
//      Un signal confirmé (bougie close) ne change plus jamais.
//    - Hyperprop ne permet pas aux scripts d'émettre des alertes : les alertes sont
//      affichées (tableau de bord, repères). Voir docs/COMPATIBILITE_HYPERPROP.md.
//
//  INSTALLATION : Indicators -> My scripts -> Create script -> coller ce fichier ->
//  Overlay -> Save & add to chart. Volet des scores : second script avec le même
//  code, "Separate pane", réglage "Général · Affichage" = Volet séparé.
// =============================================================================

// =============================================================================
//  RÉGLAGES — le panneau de réglages est généré par ces déclarations.
//  Les clés (key) sont fixes : renommer un libellé ne perd pas les valeurs.
// =============================================================================

// ---- Général ---------------------------------------------------------------
const MODE = input.select('Général · Affichage', 'overlay', [
  { value: 'overlay', label: 'Graphique : VWAP, bandes, signaux, tableau de bord' },
  { value: 'scores', label: 'Volet séparé : scores haussier et baissier' },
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

// ---- VWAP --------------------------------------------------------------------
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
const BAND1 = input.float('VWAP · Bande 1 (multiple de sigma)', 1, { key: 'band1', min: 0.1, max: 10, step: 0.1 });
const BAND2 = input.float('VWAP · Bande 2 (multiple de sigma)', 2, { key: 'band2', min: 0.1, max: 10, step: 0.1 });
const BAND3 = input.float('VWAP · Bande 3 (multiple de sigma)', 3, { key: 'band3', min: 0.1, max: 10, step: 0.1 });
const HIDE_CONNECTOR = input.bool('VWAP · Couper les lignes entre deux sessions', true);
const HIDE_PARTIAL = input.bool('VWAP · Masquer la session incomplète du début', true);
const SHOW_VWAP = input.bool('VWAP · Afficher la VWAP', true);
const VWAP_COLOR = input.color('VWAP · Couleur de la VWAP', '#B2B5BE');
const VWAP_WIDTH = input.int('VWAP · Épaisseur de la VWAP', 2, { key: 'vwapWidth', min: 1, max: 8 });
const SHOW_UP1 = input.bool('Bande haute 1 · Afficher', true);
const UP1_COLOR = input.color('Bande haute 1 · Couleur', '#F28B82');
const UP1_WIDTH = input.int('Bande haute 1 · Épaisseur', 1, { key: 'up1Width', min: 1, max: 8 });
const SHOW_UP2 = input.bool('Bande haute 2 · Afficher', true);
const UP2_COLOR = input.color('Bande haute 2 · Couleur', '#EF5350');
const UP2_WIDTH = input.int('Bande haute 2 · Épaisseur', 1, { key: 'up2Width', min: 1, max: 8 });
const SHOW_UP3 = input.bool('Bande haute 3 · Afficher', true);
const UP3_COLOR = input.color('Bande haute 3 · Couleur', '#C62828');
const UP3_WIDTH = input.int('Bande haute 3 · Épaisseur', 2, { key: 'up3Width', min: 1, max: 8 });
const SHOW_DN1 = input.bool('Bande basse 1 · Afficher', true);
const DN1_COLOR = input.color('Bande basse 1 · Couleur', '#81C995');
const DN1_WIDTH = input.int('Bande basse 1 · Épaisseur', 1, { key: 'dn1Width', min: 1, max: 8 });
const SHOW_DN2 = input.bool('Bande basse 2 · Afficher', true);
const DN2_COLOR = input.color('Bande basse 2 · Couleur', '#26A69A');
const DN2_WIDTH = input.int('Bande basse 2 · Épaisseur', 1, { key: 'dn2Width', min: 1, max: 8 });
const SHOW_DN3 = input.bool('Bande basse 3 · Afficher', true);
const DN3_COLOR = input.color('Bande basse 3 · Couleur', '#00796B');
const DN3_WIDTH = input.int('Bande basse 3 · Épaisseur', 2, { key: 'dn3Width', min: 1, max: 8 });

// ---- Zones colorées entre les bandes (Hyperprop n'a pas de "fill" : une boîte par bougie)
const ZONES = input.select('Zones · Remplissage entre les bandes', 'all', [
  { value: 'all', label: 'Bandes 1 à 2 et 2 à 3' },
  { value: 'outer', label: 'Bandes 2 à 3 seulement' },
  { value: 'off', label: 'Aucun' },
]);
const ZONE_BARS = input.int('Zones · Profondeur (bougies récentes)', 600, { key: 'zoneBars', min: 0, max: 5000 });
const ZONE_UP_INNER = input.color('Zones · Couleur haute 1 à 2', 'rgba(239,83,80,0.10)');
const ZONE_UP_OUTER = input.color('Zones · Couleur haute 2 à 3', 'rgba(239,83,80,0.22)');
const ZONE_DN_INNER = input.color('Zones · Couleur basse 1 à 2', 'rgba(38,166,154,0.10)');
const ZONE_DN_OUTER = input.color('Zones · Couleur basse 2 à 3', 'rgba(38,166,154,0.22)');

// ---- Extension statistique ------------------------------------------------------
const ATR_LENGTH = input.int('Extension · Période ATR', 14, { key: 'atrLength', min: 1, max: 500 });
const SIGMA_FLOOR_ATR = input.float('Extension · Sigma plancher (multiple de l’ATR)', 0.5, { key: 'sigmaFloorAtr', min: 0, max: 10, step: 0.05 });
const MIN_SESSION_MINUTES = input.int('Extension · Minutes minimum depuis le début de session', 15, { key: 'minSessionMinutes', min: 0, max: 1440 });
const Z_WEAK = input.float('Extension · Seuil faible (sigma)', 1, { key: 'zWeak', min: 0.1, max: 10, step: 0.1 });
const Z_MODERATE = input.float('Extension · Seuil modéré (sigma)', 2, { key: 'zModerate', min: 0.1, max: 10, step: 0.1 });
const Z_STRONG = input.float('Extension · Seuil fort (sigma)', 2.5, { key: 'zStrong', min: 0.1, max: 10, step: 0.1 });
const Z_EXTREME = input.float('Extension · Seuil extrême (sigma)', 3, { key: 'zExtreme', min: 0.1, max: 10, step: 0.1 });
const EXT_LOOKBACK = input.int('Extension · Fenêtre de recherche de l’extrême (bougies)', 10, { key: 'extLookback', min: 1, max: 200 });
const SPEED_BARS = input.int('Extension · Vitesse : nombre de bougies', 5, { key: 'speedBars', min: 1, max: 100 });
const SPEED_FAST = input.float('Extension · Vitesse forte (ATR par bougie)', 0.5, { key: 'speedFast', min: 0.01, max: 10, step: 0.05 });
const CONSEC_MIN = input.int('Extension · Durée : clôtures consécutives au-delà de la bande 1', 3, { key: 'consecMin', min: 1, max: 500 });
const CONSEC_MAX = input.int('Extension · Durée maximale avant acceptation (clôtures)', 30, { key: 'consecMax', min: 1, max: 5000 });

// ---- Épuisement du prix (bougie de rejet) ---------------------------------------
const REJ_BAND = input.select('Rejet · Bande de rejet', '2', [
  { value: '1', label: 'Bande 1' },
  { value: '2', label: 'Bande 2' },
  { value: '3', label: 'Bande 3' },
]);
const USE_BAND_REJ = input.bool('Rejet · Mèche à travers la bande et clôture à l’intérieur', true);
const USE_REENTRY = input.bool('Rejet · Réintégration après une clôture hors bande', true);
const USE_PIN = input.bool('Rejet · Pin bar (étoile filante ou marteau)', true);
const PIN_WICK_PCT = input.float('Rejet · Pin bar : mèche minimale (% de la bougie)', 50, { key: 'pinWickPct', min: 1, max: 100, step: 1 });
const PIN_BODY_PCT = input.float('Rejet · Pin bar : corps maximal (% de la bougie)', 35, { key: 'pinBodyPct', min: 0, max: 100, step: 1 });
const USE_ENGULF = input.bool('Rejet · Avalement (engulfing)', true);
const MIN_PATTERN_ATR = input.float('Rejet · Taille minimale pin bar et avalement (multiple de l’ATR)', 0.5, { key: 'minPatternAtr', min: 0, max: 10, step: 0.05 });
const USE_REJ_VOLUME = input.bool('Rejet · Volume élevé sur la bougie de rejet', true);
const REJ_VOL_MULT = input.float('Rejet · Volume élevé : multiple de la moyenne', 1.5, { key: 'rejVolMult', min: 0.1, max: 20, step: 0.1 });
const VOL_LENGTH = input.int('Rejet · Moyenne de volume (bougies)', 20, { key: 'volLength', min: 1, max: 500 });
const CONFIRM = input.select('Rejet · Confirmation', 'extreme', [
  { value: 'extreme', label: 'Clôture sous le bas du rejet (SELL) ou au-dessus du haut (BUY)' },
  { value: 'mid', label: 'Clôture au-delà du milieu de la bougie de rejet' },
  { value: 'close', label: 'Clôture au-delà de la clôture de la bougie de rejet' },
  { value: 'none', label: 'Aucune : signal à la clôture de la bougie de rejet' },
]);
const CONFIRM_BARS = input.int('Rejet · Bougies maximum pour confirmer', 3, { key: 'confirmBars', min: 1, max: 50 });

// ---- Épuisement du momentum -------------------------------------------------------
const MOM_LENGTH = input.int('Momentum · Lissage EMA des variations', 5, { key: 'momLength', min: 1, max: 100 });
const MOM_STRONG = input.float('Momentum · Impulsion forte (ATR par bougie)', 0.25, { key: 'momStrong', min: 0.01, max: 10, step: 0.05 });
const MOM_DROP_PCT = input.float('Momentum · Perte d’impulsion visée (%)', 50, { key: 'momDropPct', min: 1, max: 200, step: 5 });
const BODY_SHRINK_PCT = input.float('Momentum · Corps récents maximum (% des corps de la poussée)', 60, { key: 'bodyShrinkPct', min: 0, max: 100, step: 5 });

// ---- RSI et structure ----------------------------------------------------------
const RSI_LENGTH = input.int('RSI · Période', 14, { key: 'rsiLength', min: 2, max: 200 });
const RSI_OB = input.float('RSI · Surachat', 70, { key: 'rsiOverbought', min: 50.5, max: 100, step: 1 });
const RSI_OS = input.float('RSI · Survente', 30, { key: 'rsiOversold', min: 0, max: 49.5, step: 1 });
const USE_DIV = input.bool('RSI · Divergence', true);
const DIV_LOOKBACK = input.int('RSI · Divergence : recul maximal (bougies)', 40, { key: 'divLookback', min: 3, max: 500 });
const DIV_MIN = input.float('RSI · Divergence : écart minimal (points RSI)', 2, { key: 'divMin', min: 0, max: 50, step: 0.5 });
const RSI_TURN = input.float('RSI · Retournement : recul depuis le maximum (points)', 5, { key: 'rsiTurn', min: 0.5, max: 50, step: 0.5 });
const PIVOT_LEFT = input.int('Structure · Pivot : bougies à gauche', 3, { key: 'pivotLeft', min: 1, max: 50 });
const PIVOT_RIGHT = input.int('Structure · Pivot : bougies à droite', 2, { key: 'pivotRight', min: 1, max: 50 });

// ---- Épuisement de la volatilité ----------------------------------------------------
const CLIMAX_RANGE_ATR = input.float('Volatilité · Climax : taille minimale (multiple de l’ATR)', 1.8, { key: 'climaxRangeAtr', min: 0.1, max: 20, step: 0.1 });
const CLIMAX_VOL_MULT = input.float('Volatilité · Climax : volume minimal (multiple de la moyenne)', 2, { key: 'climaxVolMult', min: 0.1, max: 50, step: 0.1 });
const CONTRACTION_PCT = input.float('Volatilité · Contraction : taille maximale (% du climax)', 60, { key: 'contractionPct', min: 0, max: 100, step: 5 });

// ---- Continuation ratée -----------------------------------------------------------
const FAIL_BARS = input.int('Continuation ratée · Bougies sans nouvel extrême', 2, { key: 'failBars', min: 1, max: 50 });

// ---- Filtre de tendance -------------------------------------------------------------
const TREND_MODE = input.select('Tendance · Filtre', 'penalize', [
  { value: 'penalize', label: 'Pénaliser le score' },
  { value: 'block', label: 'Bloquer les signaux contre la tendance' },
  { value: 'off', label: 'Désactivé' },
]);
const TREND_BLOCK = input.select('Tendance · Bloquer contre', 'strong', [
  { value: 'strong', label: 'Une tendance forte seulement' },
  { value: 'any', label: 'Toute tendance' },
]);
const EMA_FAST = input.int('Tendance · EMA rapide', 20, { key: 'emaFast', min: 1, max: 500 });
const EMA_SLOW = input.int('Tendance · EMA lente', 50, { key: 'emaSlow', min: 2, max: 1000 });
const ADX_LENGTH = input.int('Tendance · Période ADX', 14, { key: 'adxLength', min: 2, max: 200 });
const ADX_TREND = input.float('Tendance · ADX de tendance', 25, { key: 'adxTrend', min: 1, max: 100, step: 1 });
const SLOPE_BARS = input.int('Tendance · Pente VWAP : nombre de bougies', 10, { key: 'vwapSlopeBars', min: 1, max: 500 });
const SLOPE_ATR = input.float('Tendance · Pente VWAP significative (multiple de l’ATR)', 0.3, { key: 'vwapSlopeAtr', min: 0, max: 20, step: 0.05 });

// ---- Score ---------------------------------------------------------------------------
const W_EXT = input.int('Score · Poids Extension VWAP', 20, { key: 'wExtension', min: 0, max: 100 });
const W_PRICE = input.int('Score · Poids Épuisement du prix', 20, { key: 'wPrice', min: 0, max: 100 });
const W_MOM = input.int('Score · Poids Momentum', 15, { key: 'wMomentum', min: 0, max: 100 });
const W_RSI = input.int('Score · Poids RSI', 15, { key: 'wRsi', min: 0, max: 100 });
const W_OF = input.int('Score · Poids Order Flow (indisponible)', 20, { key: 'wOrderFlow', min: 0, max: 100 });
const W_TREND = input.int('Score · Poids Filtre de tendance', 10, { key: 'wTrend', min: 0, max: 100 });
const W_VOLAT = input.int('Score · Poids Épuisement de la volatilité', 10, { key: 'wVolatility', min: 0, max: 100 });
const W_FAIL = input.int('Score · Poids Continuation ratée', 10, { key: 'wFailed', min: 0, max: 100 });
const OF_EXCLUDE = input.bool('Score · Exclure l’Order Flow indisponible du total', true);
const CLASS_WATCH = input.int('Score · Seuil WATCH', 40, { key: 'classWatch', min: 0, max: 100 });
const CLASS_POTENTIAL = input.int('Score · Seuil POTENTIAL SETUP', 60, { key: 'classPotential', min: 0, max: 100 });
const CLASS_STRONG = input.int('Score · Seuil STRONG SETUP', 75, { key: 'classStrong', min: 0, max: 100 });
const CLASS_HIGH = input.int('Score · Seuil HIGH CONFLUENCE', 90, { key: 'classHigh', min: 0, max: 100 });

// ---- Signal ------------------------------------------------------------------------
const SIGNAL_MIN_SCORE = input.int('Signal · Score minimum', 60, { key: 'signalMinScore', min: 0, max: 100 });
const EXT_MIN = input.select('Signal · Extension minimale obligatoire', 'moderate', [
  { value: 'weak', label: 'Faible' },
  { value: 'moderate', label: 'Modérée' },
  { value: 'strong', label: 'Forte' },
  { value: 'extreme', label: 'Extrême' },
]);
const MIN_RR = input.float('Signal · R/R minimum jusqu’à la VWAP (0 = aucun)', 1, { key: 'minRR', min: 0, max: 20, step: 0.1 });
const COOLDOWN = input.int('Signal · Pause après un signal (bougies)', 5, { key: 'cooldownBars', min: 0, max: 1000 });
const ONE_PER_EXTENSION = input.bool('Signal · Un seul signal par extension', true);
const SIGNAL_WINDOW = input.string('Signal · Plage horaire New York HH:MM-HH:MM (vide = toute la session)', '');
const SHOW_PROVISIONAL = input.bool('Signal · Afficher le signal provisoire de la bougie en cours', true);

// ---- Objectifs ------------------------------------------------------------------------
const TP3_MODE = input.select('Objectifs · TP3', 'band1', [
  { value: 'band1', label: 'Bande 1 opposée' },
  { value: 'band2', label: 'Bande 2 opposée' },
  { value: 'off', label: 'Aucun' },
]);
const LEVELS_MODE = input.select('Objectifs · Lignes de trade', 'last', [
  { value: 'last', label: 'Dernier signal' },
  { value: 'all', label: 'Vingt derniers signaux' },
  { value: 'off', label: 'Aucune' },
]);
const LEVEL_BARS = input.int('Objectifs · Longueur des lignes (bougies)', 30, { key: 'levelBars', min: 1, max: 1000 });

// ---- Repères ----------------------------------------------------------------------
const LABEL_STYLE = input.select('Repères · Texte des signaux', 'long', [
  { value: 'long', label: 'BULL / BEAR EXHAUSTION et score' },
  { value: 'short', label: 'BUY / SELL et score' },
]);
const SHOW_REJECTIONS = input.bool('Repères · Bougies de rejet', true);
const SHOW_INVALID = input.bool('Repères · Setups invalidés', false);
const MAX_SHOWN = input.int('Repères · Nombre maximum par type', 300, { key: 'maxShown', min: 1, max: 600 });
const BULL_COLOR = input.color('Repères · Couleur haussière', '#26A69A');
const BEAR_COLOR = input.color('Repères · Couleur baissière', '#EF5350');

// ---- Tableau de bord ----------------------------------------------------------------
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
const DASH_DETAIL = input.select('Tableau · Contenu', 'full', [
  { value: 'full', label: 'Complet' },
  { value: 'compact', label: 'Compact' },
]);

// ---- Statistiques -----------------------------------------------------------------------
const SHOW_STATS = input.bool('Stats · Afficher', true);
const STATS_POSITION = input.select('Stats · Position', 'bottom-left', POSITIONS);
const EVAL_TARGET = input.select('Stats · Objectif évalué', 'tp2', [
  { value: 'tp1', label: 'TP1 (bande intermédiaire)' },
  { value: 'tp2', label: 'TP2 (VWAP)' },
  { value: 'tp3', label: 'TP3 (bande opposée)' },
]);
const EVAL_MAX_BARS = input.int('Stats · Durée maximale d’un trade (bougies)', 60, { key: 'evalMaxBars', min: 1, max: 5000 });
const EVAL_SESSION_END = input.bool('Stats · Sortie à la fin de la session', true);
const COMMISSION = input.float('Stats · Commission aller-retour (dollars par contrat)', 0, { key: 'commission', min: 0, max: 1000, step: 0.1 });
const SLIPPAGE_TICKS = input.int('Stats · Glissement par côté (ticks)', 1, { key: 'slippageTicks', min: 0, max: 100 });

// ---- Alertes (affichées : Hyperprop ne permet pas d'alertes de script) -------------------
const ALERT_BAND2 = input.bool('Alertes · Bande 2 touchée', true);
const ALERT_BAND3 = input.bool('Alertes · Bande 3 touchée', true);
const ALERT_VWAP = input.bool('Alertes · Rejet de la VWAP', true);
const ALERT_SIGNAL = input.bool('Alertes · Signal BUY ou SELL confirmé', true);
const ALERT_SCORE = input.bool('Alertes · Score au-dessus du seuil', true);
const ALERT_SCORE_MIN = input.int('Alertes · Seuil de score', 75, { key: 'alertScoreMin', min: 0, max: 100 });
const ALERT_ROWS = input.int('Alertes · Nombre affiché dans le tableau', 2, { key: 'alertRows', min: 0, max: 20 });
const ALERT_MARKERS = input.bool('Alertes · Repères sur le graphique', false);

// ---- Volet des scores -------------------------------------------------------------------
const SCORE_STYLE = input.select('Volet scores · Style', 'lines', [
  { value: 'lines', label: 'Deux courbes de 0 à 100' },
  { value: 'mirror', label: 'Miroir : haussier en haut, baissier en bas' },
]);

// =============================================================================
//  CONSTANTES
// =============================================================================
const VERSION = '1.0.0';
const MS_MINUTE = 60000;
const MS_DAY = 86400000;

// Valeurs de départ par instrument : prudentes, NON optimisées (voir README).
// Tick et valeur du point ne servent que si le graphique ne les fournit pas.
const PRESETS = {
  NQ: { name: 'NQ', tick: 0.25, pointValue: 20, microPointValue: 2, stopBuffer: 4, minStop: 8 },
  GC: { name: 'GC', tick: 0.1, pointValue: 100, microPointValue: 10, stopBuffer: 3, minStop: 6 },
};

const LEVEL_NAMES = ['NONE', 'WEAK', 'MODERATE', 'STRONG', 'EXTREME'];
const LEVEL_INDEX = { weak: 1, moderate: 2, strong: 3, extreme: 4 };

// Pondérations internes de chaque module (somme = 1, documentées dans le README).
const EXT_PARTS = { level: 0.6, speed: 0.2, duration: 0.2 };
const PRICE_PARTS = { band: 0.35, pattern: 0.25, reentry: 0.2, volume: 0.2, confirm: 0.2 }; // plafonné à 1
const MOM_PARTS = { loss: 0.5, bodies: 0.3, counter: 0.2 };
const RSI_PARTS = { level: 0.4, divergence: 0.4, turn: 0.2 };
const VOLAT_PARTS = { rangeClimax: 0.3, volumeClimax: 0.2, contraction: 0.5 };
const FAIL_PARTS = { sweep: 0.6, stall: 0.4 };
const TREND_AGAINST = { strong: 0, normal: 0.4, none: 1 };

const DASH_BG = 'rgba(14,17,23,0.90)';
const DASH_BORDER = '#2A2E39';
const DASH_TEXT = '#D1D4DC';
const DASH_MUTED = '#787B86';
const DASH_TITLE = '#F59E0B';

// =============================================================================
//  POINT D'ENTRÉE
// =============================================================================
function compute(bars, inputs, hp, chart) {
  const ctx = chart || (hp && hp.chart) || {};
  if (!bars || !bars.length) return { plots: [] };
  const P = readParams(ctx);
  const A = analyze(bars, P);
  return P.mode === 'scores' ? buildScorePane(A, P) : buildOverlay(A, P);
}

// =============================================================================
//  PARAMÈTRES
// =============================================================================
function readParams(ctx) {
  const P = {
    mode: MODE === 'scores' ? 'scores' : 'overlay',
    lastBar: LAST_BAR === 'clock' ? 'clock' : 'open',
    priceSource: PRICE_SOURCE,
    m1: num(BAND1, 'Bande 1'), m2: num(BAND2, 'Bande 2'), m3: num(BAND3, 'Bande 3'),
    hideConnector: !!HIDE_CONNECTOR, hidePartial: !!HIDE_PARTIAL,
    zones: ZONES, zoneBars: int(ZONE_BARS),
    atrLength: int(ATR_LENGTH), sigmaFloorAtr: num(SIGMA_FLOOR_ATR, 'Sigma plancher'),
    minSessionMinutes: num(MIN_SESSION_MINUTES, 'Minutes minimum'),
    zWeak: num(Z_WEAK, 'Seuil faible'), zModerate: num(Z_MODERATE, 'Seuil modéré'),
    zStrong: num(Z_STRONG, 'Seuil fort'), zExtreme: num(Z_EXTREME, 'Seuil extrême'),
    extLookback: int(EXT_LOOKBACK), speedBars: int(SPEED_BARS), speedFast: num(SPEED_FAST, 'Vitesse forte'),
    consecMin: int(CONSEC_MIN), consecMax: int(CONSEC_MAX),
    useBandRej: !!USE_BAND_REJ, useReentry: !!USE_REENTRY, usePin: !!USE_PIN, useEngulf: !!USE_ENGULF,
    useRejVolume: !!USE_REJ_VOLUME,
    pinWickPct: num(PIN_WICK_PCT, 'Pin bar mèche'), pinBodyPct: num(PIN_BODY_PCT, 'Pin bar corps'),
    minPatternAtr: num(MIN_PATTERN_ATR, 'Taille minimale'), rejVolMult: num(REJ_VOL_MULT, 'Volume élevé'),
    volLength: int(VOL_LENGTH), confirm: CONFIRM, confirmBars: int(CONFIRM_BARS),
    momLength: int(MOM_LENGTH), momStrong: num(MOM_STRONG, 'Impulsion forte'),
    momDropPct: num(MOM_DROP_PCT, 'Perte d’impulsion'), bodyShrinkPct: num(BODY_SHRINK_PCT, 'Corps récents'),
    rsiLength: int(RSI_LENGTH), rsiOB: num(RSI_OB, 'Surachat'), rsiOS: num(RSI_OS, 'Survente'),
    useDiv: !!USE_DIV, divLookback: int(DIV_LOOKBACK), divMin: num(DIV_MIN, 'Divergence écart'),
    rsiTurn: num(RSI_TURN, 'Retournement RSI'),
    pivotLeft: int(PIVOT_LEFT), pivotRight: int(PIVOT_RIGHT),
    climaxRangeAtr: num(CLIMAX_RANGE_ATR, 'Climax taille'), climaxVolMult: num(CLIMAX_VOL_MULT, 'Climax volume'),
    contractionPct: num(CONTRACTION_PCT, 'Contraction'), failBars: int(FAIL_BARS),
    trendMode: TREND_MODE, trendBlock: TREND_BLOCK,
    emaFast: int(EMA_FAST), emaSlow: int(EMA_SLOW), adxLength: int(ADX_LENGTH),
    adxTrend: num(ADX_TREND, 'ADX de tendance'), vwapSlopeBars: int(SLOPE_BARS), vwapSlopeAtr: num(SLOPE_ATR, 'Pente VWAP'),
    wExt: int(W_EXT), wPrice: int(W_PRICE), wMom: int(W_MOM), wRsi: int(W_RSI), wOf: int(W_OF),
    wTrend: int(W_TREND), wVolat: int(W_VOLAT), wFail: int(W_FAIL), ofExclude: !!OF_EXCLUDE,
    classWatch: int(CLASS_WATCH), classPotential: int(CLASS_POTENTIAL), classStrong: int(CLASS_STRONG), classHigh: int(CLASS_HIGH),
    signalMinScore: int(SIGNAL_MIN_SCORE), extMinLevel: LEVEL_INDEX[EXT_MIN] || 2,
    minRR: num(MIN_RR, 'R/R minimum'), cooldownBars: int(COOLDOWN), onePerExtension: !!ONE_PER_EXTENSION,
    showProvisional: !!SHOW_PROVISIONAL,
    tp3Mode: TP3_MODE, levelsMode: LEVELS_MODE, levelBars: int(LEVEL_BARS),
    labelStyle: LABEL_STYLE, showRejections: !!SHOW_REJECTIONS, showInvalid: !!SHOW_INVALID,
    maxShown: Math.max(1, Math.min(600, int(MAX_SHOWN))), bullColor: BULL_COLOR, bearColor: BEAR_COLOR,
    showDash: !!SHOW_DASH, dashPosition: DASH_POSITION, dashSize: int(DASH_SIZE), dashDetail: DASH_DETAIL,
    showStats: !!SHOW_STATS, statsPosition: STATS_POSITION,
    evalTarget: EVAL_TARGET, evalMaxBars: int(EVAL_MAX_BARS), evalSessionEnd: !!EVAL_SESSION_END,
    commission: num(COMMISSION, 'Commission'), slippageTicks: int(SLIPPAGE_TICKS),
    alertBand2: !!ALERT_BAND2, alertBand3: !!ALERT_BAND3, alertVwap: !!ALERT_VWAP,
    alertSignal: !!ALERT_SIGNAL, alertScore: !!ALERT_SCORE, alertScoreMin: int(ALERT_SCORE_MIN),
    alertRows: int(ALERT_ROWS), alertMarkers: !!ALERT_MARKERS,
    scoreStyle: SCORE_STYLE,
    colors: {
      vwap: VWAP_COLOR, up1: UP1_COLOR, up2: UP2_COLOR, up3: UP3_COLOR, dn1: DN1_COLOR, dn2: DN2_COLOR, dn3: DN3_COLOR,
      zoneUpInner: ZONE_UP_INNER, zoneUpOuter: ZONE_UP_OUTER, zoneDnInner: ZONE_DN_INNER, zoneDnOuter: ZONE_DN_OUTER,
    },
    show: { vwap: !!SHOW_VWAP, up1: !!SHOW_UP1, up2: !!SHOW_UP2, up3: !!SHOW_UP3, dn1: !!SHOW_DN1, dn2: !!SHOW_DN2, dn3: !!SHOW_DN3 },
    widths: { vwap: int(VWAP_WIDTH), up1: int(UP1_WIDTH), up2: int(UP2_WIDTH), up3: int(UP3_WIDTH), dn1: int(DN1_WIDTH), dn2: int(DN2_WIDTH), dn3: int(DN3_WIDTH) },
  };

  if (SESSION === 'rth') { P.session = 'rth'; P.sessionStartMin = 9 * 60 + 30; P.sessionEndMin = 16 * 60; }
  else if (SESSION === 'custom') {
    P.session = 'custom';
    P.sessionStartMin = parseHHMM(CUSTOM_START, 'début de la fenêtre libre');
    P.sessionEndMin = parseHHMM(CUSTOM_END, 'fin de la fenêtre libre');
  } else { P.session = 'globex'; P.sessionStartMin = 18 * 60; P.sessionEndMin = 17 * 60; }

  if (!(P.m1 > 0 && P.m1 < P.m2 && P.m2 < P.m3)) {
    fail('les multiplicateurs de bandes doivent être croissants (bande 1 < bande 2 < bande 3).');
  }
  if (!(P.zWeak < P.zModerate && P.zModerate < P.zStrong && P.zStrong < P.zExtreme)) {
    fail('les seuils d’extension doivent être croissants (faible < modéré < fort < extrême).');
  }
  if (!(P.classWatch <= P.classPotential && P.classPotential <= P.classStrong && P.classStrong <= P.classHigh)) {
    fail('les seuils de classe du score doivent être croissants.');
  }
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

function fail(msg) { throw new Error('ILIAN E&E : ' + msg); }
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
  A.rsi = rsiPine(C, P.rsiLength);
  A.emaF = seededAverage(C, P.emaFast, 2 / (P.emaFast + 1));
  A.emaS = seededAverage(C, P.emaSlow, 2 / (P.emaSlow + 1));
  dmiPine(A, P.adxLength);
  A.volAvgPrev = rollingMeanPrev(V, P.volLength);
  const diff = nanArray(n);
  for (let i = 1; i < n; i++) diff[i] = C[i] - C[i - 1];
  const momE = seededAverage(diff, P.momLength, 2 / (P.momLength + 1));
  A.mom = nanArray(n);
  for (let i = 0; i < n; i++) if (A.atr[i] > 0) A.mom[i] = momE[i] / A.atr[i];

  A.sigmaEff = nanArray(n);
  for (let i = 0; i < n; i++) {
    if (!isFinite(A.sigma[i])) continue;
    const floor = A.atr[i] > 0 ? P.sigmaFloorAtr * A.atr[i] : 0;
    A.sigmaEff[i] = Math.max(A.sigma[i], floor);
  }
  computeTrend(A, P);

  A.signals = []; A.rejections = []; A.invalidations = []; A.alerts = []; A.filtered = [];
  A.sides = [buildSide(A, P, 1), buildSide(A, P, -1)];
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

// ---- VWAP de session : moyenne et variance pondérées par le volume (West, 1979) ----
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
const DST_CACHE = {};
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
// Session [début ; fin[ en minutes heure de New York (peut passer minuit).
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
// Moyenne amorcée par une moyenne simple puis récursive (EMA : alpha = 2/(n+1) ; RMA : 1/n).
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
function rsiPine(C, len) {
  const n = C.length, up = nanArray(n), dn = nanArray(n);
  for (let i = 1; i < n; i++) { const ch = C[i] - C[i - 1]; up[i] = ch > 0 ? ch : 0; dn[i] = ch < 0 ? -ch : 0; }
  const ru = seededAverage(up, len, 1 / len), rd = seededAverage(dn, len, 1 / len);
  const out = nanArray(n);
  for (let i = 0; i < n; i++) {
    if (!isFinite(ru[i]) || !isFinite(rd[i])) continue;
    out[i] = rd[i] === 0 ? 100 : ru[i] === 0 ? 0 : 100 - 100 / (1 + ru[i] / rd[i]);
  }
  return out;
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

// ---- Filtre de tendance : phases directionnelles ----
// u1 EMA rapide vs lente, u2 pente de l'EMA rapide (3 bougies), u3 pente de la VWAP
// (en ATR), u4 ADX >= seuil avec sens des DI. Somme 4 = forte hausse, >= 2 = hausse,
// -4 = forte baisse, <= -2 = baisse, sinon range.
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

// ---- Un côté = un sens d'extension : d = +1 extension haute (setup SELL, épuisement
// haussier = "BEAR"), d = -1 extension basse (setup BUY, "BULL"). Toutes les règles
// sont écrites une fois avec d et s'appliquent en miroir.
function buildSide(A, P, d) {
  const n = A.n, X = d > 0 ? A.H : A.L;
  const S = {
    d: d, name: d > 0 ? 'BEAR' : 'BULL', side: d > 0 ? 'SELL' : 'BUY', X: X,
    zExt: nanArray(n), zC: nanArray(n), consec: new Int32Array(n), rsi: nanArray(n),
    score: nanArray(n), pivots: [], lastComp: null, state: freshState(),
  };
  for (let i = 0; i < n; i++) {
    if (isFinite(A.rsi[i])) S.rsi[i] = d > 0 ? A.rsi[i] : 100 - A.rsi[i];
    const s = A.sigmaEff[i];
    if (!(s > 0) || !isFinite(A.vwap[i])) continue;
    S.zExt[i] = d * (X[i] - A.vwap[i]) / s;
    S.zC[i] = d * (A.C[i] - A.vwap[i]) / s;
    S.consec[i] = S.zC[i] >= P.zWeak ? (A.isStart[i] || i === 0 ? 1 : S.consec[i - 1] + 1) : 0;
  }
  // Pivots (sommets pour d=+1, creux pour d=-1). Un pivot en p n'est CONNU qu'à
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
    epBand2: false, epBand3: false, epScore: false, lastVwapAlert: -1e9,
    status: 'NONE', statusBar: -1, filterReason: '',
  };
}
function resetSession(st) {
  st.pending = null; st.armed = true; st.inEpisode = false;
  st.epBand2 = false; st.epBand3 = false; st.epScore = false;
}
function setStatus(st, status, i) { st.status = status; st.statusBar = i; }

function latestPivot(S, maxP) {
  const a = S.pivots;
  let lo = 0, hi = a.length - 1, best = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (a[mid] <= maxP) { best = a[mid]; lo = mid + 1; } else hi = mid - 1;
  }
  return best;
}

function levelOf(z, P) {
  if (!(z >= P.zWeak)) return 0;
  if (z >= P.zExtreme) return 4;
  if (z >= P.zStrong) return 3;
  if (z >= P.zModerate) return 2;
  return 1;
}

function classOf(score, P) {
  if (score >= P.classHigh) return 'HIGH CONFLUENCE';
  if (score >= P.classStrong) return 'STRONG SETUP';
  if (score >= P.classPotential) return 'POTENTIAL SETUP';
  if (score >= P.classWatch) return 'WATCH';
  return 'NO SETUP';
}

// ---- Bougie de rejet (épuisement du prix) sur la bougie i ----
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

// Avalement contraire au sens d'extension (baissier pour d=+1, haussier pour d=-1).
function engulfingAt(A, P, d, i) {
  if (i < 1 || A.sessFirst[i] < 0 || i <= A.sessFirst[i]) return false;
  const o = A.O[i], c = A.C[i], po = A.O[i - 1], pc = A.C[i - 1];
  const range = A.H[i] - A.L[i];
  return d * (c - o) < 0 && d * (pc - po) > 0 && d * (o - pc) >= 0 && d * (c - po) <= 0 &&
    Math.abs(c - o) > Math.abs(pc - po) && range >= P.minPatternAtr * A.atr[i];
}

function confirmLevel(A, P, d, r) {
  if (P.confirm === 'close') return A.C[r];
  if (P.confirm === 'mid') return (A.H[r] + A.L[r]) / 2;
  return d > 0 ? A.L[r] : A.H[r];
}

// Extrême statistique de la fenêtre [i - extLookback + 1 ; i] (dans la session).
function extremeIndex(A, P, S, i) {
  const lo = Math.max(A.sessFirst[i], i - P.extLookback + 1);
  let e = i, best = -Infinity;
  for (let k = lo; k <= i; k++) if (S.zExt[k] >= best) { best = S.zExt[k]; e = k; }
  return e;
}

// ---- Les modules, chacun noté de 0 à 1, pour le côté S à la bougie i ----
// e : extrême de l'extension ; R : bougie de rejet active (-1 si aucune).
function components(A, P, S, i, e, R, rf, confirmNow) {
  const d = S.d, X = S.X, C = A.C, O = A.O, atr = A.atr;
  const lo = A.sessFirst[i];
  const c = { e: e, R: R };

  // 1. Extension statistique
  c.zx = S.zExt[e];
  c.level = levelOf(c.zx, P);
  const s0 = Math.max(lo, e - P.speedBars);
  c.speed = e > s0 && atr[e] > 0 ? d * (X[e] - C[s0]) / ((e - s0) * atr[e]) : 0;
  c.duration = Math.max(S.consec[e], e > lo ? S.consec[e - 1] : 0);
  const durScore = c.duration > P.consecMax ? 0 : clamp01(c.duration / P.consecMin);
  c.ext = EXT_PARTS.level * c.level / 4 + EXT_PARTS.speed * clamp01(c.speed / P.speedFast) + EXT_PARTS.duration * durScore;

  // 2. Épuisement du prix (somme des éléments présents, plafonnée à 1)
  c.pf = { band: false, pattern: false, reentry: false, volume: false, confirm: false };
  c.price = 0;
  if (R >= 0 && rf) {
    c.pf.band = rf.band;
    c.pf.reentry = rf.reentry;
    c.pf.volume = rf.volume;
    c.pf.pattern = (P.usePin && rf.pin) || (P.useEngulf && rf.engulf) || (P.useEngulf && i > R && engulfingAt(A, P, d, i));
    c.pf.confirm = !!confirmNow;
    let sum = 0, max = 0;
    const add = function (enabled, w, on) { if (!enabled) return; max += w; if (on) sum += w; };
    add(P.useBandRej, PRICE_PARTS.band, c.pf.band);
    add(P.usePin || P.useEngulf, PRICE_PARTS.pattern, c.pf.pattern);
    add(P.useReentry, PRICE_PARTS.reentry, c.pf.reentry);
    add(P.useRejVolume, PRICE_PARTS.volume, c.pf.volume);
    add(P.confirm !== 'none', PRICE_PARTS.confirm, c.pf.confirm);
    c.price = max > 0 ? Math.min(1, sum / Math.min(1, max)) : 0;
  }

  // 3. Épuisement du momentum
  const a = Math.max(lo, e - P.speedBars);
  let peak = -Infinity;
  for (let k = a; k <= e; k++) { const m = d * A.mom[k]; if (m > peak) peak = m; }
  const mNow = d * A.mom[i];
  c.momPeak = peak;
  c.momLoss = peak > 0 && isFinite(mNow) ? clamp01((peak - mNow) / (peak * P.momDropPct / 100)) : 0;
  const strength = peak >= P.momStrong ? 1 : 0.5;
  const pushBody = avgDirBody(A, d, Math.max(lo, e - P.speedBars + 1), e);
  const recentBody = avgDirBody(A, d, Math.max(lo, i - 1), i);
  const shrinkDen = 1 - P.bodyShrinkPct / 100;
  c.bodies = pushBody > 0 ? (shrinkDen <= 0 ? (recentBody <= pushBody ? 1 : 0) : clamp01((1 - recentBody / pushBody) / shrinkDen)) : 0;
  c.counter = d * (C[i] - O[i]) < 0 ? 1 : 0;
  c.mom = MOM_PARTS.loss * c.momLoss * strength + MOM_PARTS.bodies * c.bodies + MOM_PARTS.counter * c.counter;

  // 4. RSI : niveau, divergence, retournement (RSI transformé : 100 - RSI côté BULL)
  const thr = d > 0 ? P.rsiOB : 100 - P.rsiOS;
  let rmax = -Infinity;
  for (let k = Math.max(lo, e - 2); k <= i; k++) if (S.rsi[k] > rmax) rmax = S.rsi[k];
  c.rsiMax = rmax;
  c.rsiLevel = isFinite(rmax) ? clamp01((rmax - 50) / (thr - 50)) : 0;
  const p = latestPivot(S, Math.min(e - 2, i - P.pivotRight));
  c.pivot = p >= 0 && e - p <= P.divLookback ? p : -1;
  c.divergence = c.pivot >= 0 && d * X[e] > d * X[c.pivot] && S.rsi[e] < S.rsi[c.pivot] - P.divMin;
  c.rsiTurn = isFinite(rmax) && isFinite(S.rsi[i]) ? clamp01((rmax - S.rsi[i]) / P.rsiTurn) : 0;
  c.rsi = P.useDiv
    ? RSI_PARTS.level * c.rsiLevel + RSI_PARTS.divergence * (c.divergence ? 1 : 0) + RSI_PARTS.turn * c.rsiTurn
    : (RSI_PARTS.level * c.rsiLevel + RSI_PARTS.turn * c.rsiTurn) / (RSI_PARTS.level + RSI_PARTS.turn);

  // 5. Épuisement de la volatilité : climax puis contraction
  let cb = a;
  for (let k = a; k <= e; k++) if (A.H[k] - A.L[k] >= A.H[cb] - A.L[cb]) cb = k;
  const cbRange = A.H[cb] - A.L[cb];
  const atrRef = cb > 0 && atr[cb - 1] > 0 ? atr[cb - 1] : atr[cb];
  c.climaxBar = cb;
  c.rangeClimax = atrRef > 0 && cbRange >= P.climaxRangeAtr * atrRef;
  c.volumeClimax = false;
  for (let k = a; k <= e; k++) if (A.volAvgPrev[k] > 0 && A.V[k] >= P.climaxVolMult * A.volAvgPrev[k]) { c.volumeClimax = true; break; }
  c.contraction = 0;
  if (i > cb && cbRange > 0) {
    let sr = 0;
    for (let k = cb + 1; k <= i; k++) sr += A.H[k] - A.L[k];
    const ratio = sr / (i - cb) / cbRange;
    const den = 1 - P.contractionPct / 100;
    c.contraction = den <= 0 ? (ratio <= 1 ? 1 : 0) : clamp01((1 - ratio) / den);
  }
  c.volat = VOLAT_PARTS.rangeClimax * (c.rangeClimax ? 1 : 0) + VOLAT_PARTS.volumeClimax * (c.volumeClimax ? 1 : 0) +
    VOLAT_PARTS.contraction * c.contraction;

  // 6. Continuation ratée : dépassement du dernier pivot puis retour ; pas de nouvel extrême
  c.sweep = c.pivot >= 0 && d * X[e] > d * X[c.pivot] && d * C[i] < d * X[c.pivot];
  let noNew = true;
  for (let k = e + 1; k <= i; k++) if (d * X[k] > d * X[e]) { noNew = false; break; }
  c.stall = noNew ? clamp01((i - e) / P.failBars) : 0;
  c.fail = FAIL_PARTS.sweep * (c.sweep ? 1 : 0) + FAIL_PARTS.stall * c.stall;

  // 7. Filtre de tendance (contre-tendance = extension dans le sens de la tendance)
  c.phase = A.phase[i];
  const against = d * c.phase;
  c.trend = against >= 2 ? TREND_AGAINST.strong : against === 1 ? TREND_AGAINST.normal : TREND_AGAINST.none;
  c.blocked = P.trendMode === 'block' && (P.trendBlock === 'any' ? against >= 1 : against >= 2);

  // 8. Order Flow : indisponible dans Hyperprop Script (pas de bid/ask ni de transactions)
  c.of = null;
  return c;
}

function avgDirBody(A, d, from, to) {
  let s = 0, k = 0;
  for (let j = from; j <= to; j++) { const b = d * (A.C[j] - A.O[j]); s += b > 0 ? b : 0; k++; }
  return k > 0 ? s / k : 0;
}

// Score /100 normalisé sur les modules actifs et disponibles.
function totalScore(c, P) {
  const mods = [
    [P.wExt, c.ext], [P.wPrice, c.price], [P.wMom, c.mom], [P.wRsi, c.rsi],
    [P.wVolat, c.volat], [P.wFail, c.fail], [P.trendMode === 'off' ? 0 : P.wTrend, c.trend],
  ];
  let num = 0, den = 0;
  for (let k = 0; k < mods.length; k++) if (mods[k][0] > 0) { num += mods[k][0] * mods[k][1]; den += mods[k][0]; }
  if (!P.ofExclude) den += P.wOf;           // Order Flow compté à 0 point
  return den > 0 ? Math.round(100 * num / den) : 0;
}

// ---- Une bougie pour un côté : cycle de vie du setup, score, signal, alertes ----
function stepSide(A, P, S, i) {
  const st = S.state, d = S.d, X = S.X;
  if (!A.inSess[i]) { resetSession(st); st.lastSignal = null; return; }
  if (A.isStart[i]) { resetSession(st); st.lastSignal = null; }
  if (!isFinite(S.zExt[i]) || !A.trendReady[i] || !isFinite(A.rsi[i]) || !(A.atr[i] > 0)) return;
  const live = i === A.n - 1 && !A.lastClosed;

  // 1. Début d'une extension (épisode)
  if (!st.inEpisode && S.zExt[i] >= P.zWeak) { st.inEpisode = true; st.episode++; }
  // 2. Invalidation du dernier signal : son stop est touché -> un nouveau setup est permis
  if (st.lastSignal && !st.lastSignal.stopSeen && d * (X[i] - st.lastSignal.stop) >= 0) {
    st.lastSignal.stopSeen = true; st.armed = true;
  }
  // 3. Setup en formation : invalidé si l'extrême du rejet est dépassé, expiré après N bougies
  if (st.pending) {
    if (d * (X[i] - st.pending.ext) > 0) {
      A.invalidations.push({ i: i, d: d, r: st.pending.r, live: live });
      setStatus(st, 'INVALIDATED', i); st.pending = null;
    } else if (i - st.pending.r > P.confirmBars) {
      setStatus(st, 'EXPIRED', i); st.pending = null;
    }
  }
  // 4. Bougie de rejet, extrême de l'extension, score
  const rej = rejectionAt(A, P, S, i);
  const e = extremeIndex(A, P, S, i);
  let R = -1, rf = null, confirmNow = false;
  if (st.pending) { R = st.pending.r; rf = st.pending.flags; confirmNow = d * (A.C[i] - st.pending.level) < 0; }
  else if (rej.any) { R = i; rf = rej; }
  const comp = components(A, P, S, i, e, R, rf, confirmNow);
  // Sans extension (aucun extrême au-delà du seuil faible dans la fenêtre), il n'y a
  // rien à épuiser : le score est nul.
  const score = comp.level > 0 ? totalScore(comp, P) : 0;
  S.score[i] = score;
  if (i === A.n - 1) S.lastComp = comp;

  // 5. Décision
  let candidateR = -1;
  if (P.confirm === 'none') { if (rej.any) candidateR = i; }
  else if (st.pending && confirmNow) candidateR = st.pending.r;

  if (candidateR >= 0) {
    st.pending = null;
    const v = evaluateCandidate(A, P, S, i, candidateR, comp, score, live);
    if (v.signal) {
      A.signals.push(v.signal);
      setStatus(st, 'CONFIRMED', i);
      if (!live) {
        st.lastSignal = v.signal; st.lastSignalBar = i; st.armed = false;
        if (P.alertSignal) pushAlert(A, i, d, 'SIGNAL', v.signal.side + ' confirmed · score ' + score, false);
      }
    } else {
      setStatus(st, 'FILTERED', i); st.filterReason = v.reason;
      A.filtered.push({ i: i, d: d, reason: v.reason, score: score, live: live });
    }
  } else if (!st.pending && rej.any && P.confirm !== 'none' && comp.level >= P.extMinLevel) {
    st.pending = { r: i, ext: X[i], level: confirmLevel(A, P, d, i), flags: rej };
    setStatus(st, 'FORMING', i);
  }
  if (rej.any && comp.level >= P.extMinLevel) A.rejections.push({ i: i, d: d, live: live });

  // 6. Alertes (une seule fois par extension ; réarmées au retour à la VWAP). Pas
  // d'alerte de bande pendant l'échauffement de session : σ n'y a pas encore de sens.
  const vw = A.vwap[i], sg = A.sigma[i];
  const sign = d > 0 ? '+' : '−';
  const warm = (A.T[i] - A.sessStartUtc[i]) / MS_MINUTE >= P.minSessionMinutes && !A.partial[i];
  if (warm && P.alertBand2 && !st.epBand2 && d * (X[i] - (vw + d * P.m2 * sg)) >= 0) {
    st.epBand2 = true; pushAlert(A, i, d, 'BAND2', sign + P.m2 + 'σ touched', live);
  }
  if (warm && P.alertBand3 && !st.epBand3 && d * (X[i] - (vw + d * P.m3 * sg)) >= 0) {
    st.epBand3 = true; pushAlert(A, i, d, 'BAND3', sign + P.m3 + 'σ touched', live);
  }
  if (warm && P.alertScore && !st.epScore && st.inEpisode && score >= P.alertScoreMin) {
    st.epScore = true; pushAlert(A, i, d, 'SCORE', S.name + ' score ' + score + ' ≥ ' + P.alertScoreMin, live);
  }
  if (warm && P.alertVwap && i - st.lastVwapAlert > P.cooldownBars) {
    const touch = d > 0 ? A.H[i] >= vw && A.C[i] < vw && A.O[i] < vw : A.L[i] <= vw && A.C[i] > vw && A.O[i] > vw;
    if (touch) { st.lastVwapAlert = i; pushAlert(A, i, d, 'VWAP', 'VWAP rejection (' + (d > 0 ? 'resistance' : 'support') + ')', live); }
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
  if (comp.level < P.extMinLevel) return { reason: 'extension ' + LEVEL_NAMES[comp.level] };
  if (comp.blocked) return { reason: 'blocked by trend' };
  if (score < P.signalMinScore) return { reason: 'score ' + score + ' < ' + P.signalMinScore };
  if (P.onePerExtension && !st.armed) return { reason: 'already signaled in this extension' };
  if (i - st.lastSignalBar < P.cooldownBars) return { reason: 'cooldown' };
  const lv = tradeLevels(A, P, d, i, r);
  if (!lv) return { reason: 'no room to VWAP' };
  if (P.minRR > 0 && lv.rr2 < P.minRR) return { reason: 'R/R ' + lv.rr2.toFixed(2) + ' < ' + P.minRR };
  const sig = {
    i: i, d: d, side: S.side, name: S.name, r: r, e: comp.e, score: score, cls: classOf(score, P),
    level: comp.level, zx: comp.zx, comp: comp, provisional: live, bucket: sessionBucket(A.T[i]), time: A.T[i],
  };
  for (const k in lv) sig[k] = lv[k];
  return { signal: sig };
}

// ---- Niveaux de trade (affichés, jamais exécutés) ----
// Entrée = clôture de la bougie de signal. Invalidation = extrême du rejet + marge.
// TP1 = bande intermédiaire la plus proche entre l'entrée et la VWAP (sinon mi-chemin),
// TP2 = VWAP, TP3 = bande opposée. Arrondis au tick du côté prudent.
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
  const ms = [P.m3, P.m2, P.m1];
  for (let k = 0; k < 3; k++) {
    const lvl = vw + d * ms[k] * sg;
    if (d * (entry - lvl) >= tick && d * (lvl - vw) > 0) { tp1 = lvl; tp1Name = 'band ' + (3 - k); break; }
  }
  if (tp1 === null) tp1 = (entry + vw) / 2;
  tp1 = roundTick(tp1, P, d);
  const tp3 = P.tp3Mode === 'off' ? null : roundTick(vw - d * (P.tp3Mode === 'band2' ? P.m2 : P.m1) * sg, P, d);
  const risk = d * (stop - entry);
  const rew = function (x) { return x === null ? null : d * (entry - x); };
  if (!(risk > 0) || !(rew(tp2) > 0)) return null;
  const ticks = function (x) { return x === null ? null : Math.round(x / tick); };
  return {
    entry: entry, stop: stop, tp1: tp1, tp2: tp2, tp3: tp3, tp1Name: tp1Name, risk: risk,
    rr1: rew(tp1) / risk, rr2: rew(tp2) / risk, rr3: tp3 === null ? null : rew(tp3) / risk,
    stopTicks: ticks(risk), tp1Ticks: ticks(rew(tp1)), tp2Ticks: ticks(rew(tp2)), tp3Ticks: ticks(rew(tp3)),
  };
}

function roundTick(x, P, d) {
  const t = P.instrument.tick;
  const q = d > 0 ? Math.ceil(x / t - 1e-9) : Math.floor(x / t + 1e-9);
  return +(q * t).toFixed(P.decimals);
}

// =============================================================================
//  STATISTIQUES (sans anticipation : seules les bougies APRÈS le signal comptent,
//  et seulement des bougies closes)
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

function evaluateOutcome(A, P, s) {
  const d = s.d, last = A.lastClosedIdx;
  let target = s.tp2;
  if (P.evalTarget === 'tp1') target = s.tp1;
  else if (P.evalTarget === 'tp3' && s.tp3 !== null) target = s.tp3;
  const adv = d > 0 ? A.H : A.L, fav = d > 0 ? A.L : A.H;
  const endBar = s.i + P.evalMaxBars;
  let exit = null, how = 'open', j = s.i + 1;
  for (; j <= last && j <= endBar; j++) {
    if (P.evalSessionEnd && (!A.inSess[j] || A.sessId[j] !== A.sessId[s.i])) { j--; exit = A.C[j]; how = 'session'; break; }
    if (d * (adv[j] - s.stop) >= 0) { exit = d > 0 ? Math.max(s.stop, A.O[j]) : Math.min(s.stop, A.O[j]); how = 'stop'; break; }
    if (d * (target - fav[j]) >= 0) { exit = target; how = 'target'; break; }
  }
  if (exit === null) {
    if (j > endBar) { j = endBar; exit = A.C[j]; how = 'time'; }
    else return { status: 'open' };
  }
  const pts = d * (s.entry - exit);
  const tickValue = P.instrument.tick * P.instrument.pointValue;
  const net = pts * P.instrument.pointValue - P.commission - 2 * P.slippageTicks * tickValue;
  return { status: how, exitIdx: j, exit: exit, pts: pts, r: pts / s.risk, net: net };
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
  const onSignal = {};
  for (let k = 0; k < shown.length; k++) onSignal[shown[k].i + ':' + shown[k].d] = true;

  if (P.showRejections) {
    const rj = A.rejections.slice(-P.maxShown);
    for (let k = 0; k < rj.length; k++) {
      const r = rj[k];
      if (onSignal[r.i + ':' + r.d]) continue;
      out.markers.push({
        x: r.i, y: r.d > 0 ? 'above' : 'below', shape: r.d > 0 ? 'triangle-down' : 'triangle-up',
        color: fade(r.d > 0 ? P.bearColor : P.bullColor, r.live ? 0.35 : 0.6),
        text: P.labelStyle === 'long' ? (r.d > 0 ? 'BEAR REJECTION' : 'BULL REJECTION') : 'REJ',
        textColor: fade(r.d > 0 ? P.bearColor : P.bullColor, 0.9),
      });
    }
  }
  if (P.showInvalid) {
    const iv = A.invalidations.slice(-P.maxShown);
    for (let k = 0; k < iv.length; k++) {
      out.markers.push({ x: iv[k].i, y: iv[k].d > 0 ? 'above' : 'below', shape: 'circle',
        color: 'rgba(158,158,158,0.8)', text: 'INVALIDATED', textColor: '#9E9E9E' });
    }
  }
  if (P.alertMarkers) {
    const al = A.alerts.slice(-200);
    for (let k = 0; k < al.length; k++) {
      out.markers.push({ x: al[k].i, y: al[k].d > 0 ? 'above' : 'below', shape: 'square',
        color: 'rgba(255,183,77,0.85)', text: al[k].type, textColor: '#FFB74D' });
    }
  }

  for (let k = 0; k < shown.length; k++) {
    const s = shown[k];
    const base = P.labelStyle === 'short' ? s.side + ' ' + s.score : s.name + ' EXHAUSTION ' + s.score;
    const col = s.d > 0 ? P.bearColor : P.bullColor;
    out.labels.push({
      x: s.i, y: s.d > 0 ? A.H[s.i] : A.L[s.i], text: s.provisional ? base + ' ? (provisional)' : base,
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
  const specs = [
    ['vwap', 'VWAP', 0], ['up1', 'VWAP +' + P.m1 + 'σ', P.m1], ['dn1', 'VWAP −' + P.m1 + 'σ', -P.m1],
    ['up2', 'VWAP +' + P.m2 + 'σ', P.m2], ['dn2', 'VWAP −' + P.m2 + 'σ', -P.m2],
    ['up3', 'VWAP +' + P.m3 + 'σ', P.m3], ['dn3', 'VWAP −' + P.m3 + 'σ', -P.m3],
  ];
  for (let k = 0; k < specs.length; k++) {
    const key = specs[k][0], mult = specs[k][2];
    if (!P.show[key]) continue;
    const values = new Array(n);
    for (let i = 0; i < n; i++) {
      const v = A.vwap[i] + mult * A.sigma[i];
      values[i] = showBar(A, P, i) && isFinite(v) ? v : null;
    }
    plots.push({ title: specs[k][1], values: values, color: P.colors[key], width: P.widths[key] });
  }
  return plots;
}

// Hyperprop ne sait pas remplir entre deux courbes : une boîte translucide par bougie
// et par zone, de la plus récente à la plus ancienne (la limite de 2000 boîtes visibles
// garde ainsi les plus récentes).
function buildZones(A, P) {
  const boxes = [];
  if (P.zones === 'off' || P.zoneBars <= 0) return boxes;
  const stop = Math.max(0, A.n - P.zoneBars);
  const none = 'rgba(0,0,0,0)';
  for (let i = A.n - 1; i >= stop; i--) {
    if (!showBar(A, P, i) || !(A.sigma[i] > 0)) continue;
    const vw = A.vwap[i], sg = A.sigma[i];
    const x1 = i - 0.5, x2 = i + 0.5;
    boxes.push({ x1: x1, x2: x2, y1: vw + P.m3 * sg, y2: vw + P.m2 * sg, bg: P.colors.zoneUpOuter, border: none, borderWidth: 0 });
    boxes.push({ x1: x1, x2: x2, y1: vw - P.m2 * sg, y2: vw - P.m3 * sg, bg: P.colors.zoneDnOuter, border: none, borderWidth: 0 });
    if (P.zones === 'all') {
      boxes.push({ x1: x1, x2: x2, y1: vw + P.m2 * sg, y2: vw + P.m1 * sg, bg: P.colors.zoneUpInner, border: none, borderWidth: 0 });
      boxes.push({ x1: x1, x2: x2, y1: vw - P.m1 * sg, y2: vw - P.m2 * sg, bg: P.colors.zoneDnInner, border: none, borderWidth: 0 });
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
    { y: s.tp1, color: 'rgba(38,166,154,0.7)', style: 'dashed', text: 'TP1 ' + s.tp1Name + ' ' + fp(s.tp1) + ' · ' + s.tp1Ticks + 't · ' + s.rr1.toFixed(2) + 'R' },
    { y: s.tp2, color: '#26A69A', style: 'solid', text: 'TP2 VWAP ' + fp(s.tp2) + ' · ' + s.tp2Ticks + 't · ' + s.rr2.toFixed(2) + 'R' },
  ];
  if (s.tp3 !== null) items.push({ y: s.tp3, color: 'rgba(38,166,154,0.45)', style: 'dotted', text: 'TP3 ' + fp(s.tp3) + ' · ' + s.tp3Ticks + 't · ' + s.rr3.toFixed(2) + 'R' });
  for (let k = 0; k < items.length; k++) {
    const it = items[k];
    out.lines.push({ x1: x1, y1: it.y, x2: x2, y2: it.y, color: it.color, width: 1, style: it.style });
    if (withLabels) out.labels.push({ x: x2, y: it.y, text: it.text, color: 'rgba(20,24,32,0.85)', textColor: it.color.indexOf('rgba') === 0 ? '#B2DFDB' : it.color, anchor: 'right', size: 10 });
  }
}

// =============================================================================
//  TABLEAU DE BORD
// =============================================================================
function buildDashboard(A, P) {
  const n = A.n, i = n - 1;
  const bear = A.sides[0], bull = A.sides[1];
  const cb = bear.lastComp, cl = bull.lastComp;
  const rows = [];
  const row = function (label, value, color) { rows.push([{ text: label, color: DASH_MUTED }, { text: value, color: color || DASH_TEXT }]); };
  rows.push([{ text: 'ILIAN EXTENSION & EXHAUSTION PRO', color: DASH_TITLE }, { text: 'v' + VERSION, color: DASH_MUTED, align: 'right' }]);

  const tf = P.timeframe || fmtPeriod(A.period);
  const validated = A.period === 60000 || A.period === 300000;
  row('Instrument', (P.instrument.symbol || '—') + ' · preset ' + P.instrument.presetName);
  row('Timeframe', tf + (validated ? '' : ' (not validated)'), validated ? DASH_TEXT : '#FFB74D');

  const inS = A.inSess[i] === 1;
  const sessName = P.session === 'globex' ? 'CME Globex' : P.session === 'rth' ? 'RTH' : 'Custom ' + hhmm(P.sessionStartMin) + '–' + hhmm(P.sessionEndMin);
  let sessTxt = inS ? sessName + ' · ' + sessionBucket(A.T[i]) : 'Out of session';
  if (inS && A.partial[i]) sessTxt += ' · partial';
  if (inS && (A.T[i] - A.sessStartUtc[i]) / MS_MINUTE < P.minSessionMinutes) sessTxt += ' · warm-up';
  row('Session', sessTxt, inS ? DASH_TEXT : DASH_MUTED);

  const vw = A.vwap[i], sg = A.sigma[i];
  row('VWAP', isFinite(vw) ? fmtPrice(vw, P) : '—');
  if (isFinite(vw) && sg > 0) {
    const z = (A.C[i] - vw) / sg;
    const tk = Math.round((A.C[i] - vw) / P.instrument.tick);
    row('Deviation', (z >= 0 ? '+' : '') + z.toFixed(2) + 'σ · ' + (tk >= 0 ? '+' : '') + tk + ' ticks',
      z >= P.m2 ? P.bearColor : z <= -P.m2 ? P.bullColor : DASH_TEXT);
  } else row('Deviation', '—');

  const phaseTxt = ['STRONG DOWNTREND', 'DOWNTREND', 'RANGE', 'UPTREND', 'STRONG UPTREND'][A.phase[i] + 2];
  row('Trend Bias', A.trendReady[i] ? phaseTxt + (P.trendMode === 'off' ? ' (filter off)' : ' · ' + P.trendMode) : 'warming up',
    A.phase[i] > 0 ? P.bullColor : A.phase[i] < 0 ? P.bearColor : DASH_TEXT);

  // côté dominant : extension la plus forte à la dernière bougie
  const act = cb && cl ? (cb.zx >= cl.zx ? 0 : 1) : cb ? 0 : cl ? 1 : -1;
  const ac = act === 0 ? cb : act === 1 ? cl : null;
  const aS = act === 0 ? bear : act === 1 ? bull : null;
  if (ac && ac.level > 0) {
    row('Extension Status', (aS.d > 0 ? 'UP' : 'DOWN') + ' · ' + LEVEL_NAMES[ac.level] + ' (' + ac.zx.toFixed(2) + 'σ)',
      ac.level >= 3 ? (aS.d > 0 ? P.bearColor : P.bullColor) : DASH_TEXT);
  } else row('Extension Status', ac ? 'NONE (inside ±' + P.zWeak + 'σ)' : '—', DASH_MUTED);

  row('Reversal Status', reversalText(A, P), DASH_TEXT);

  if (P.dashDetail !== 'compact') {
    if (ac) {
      const nm = aS.name + ' ';
      row('Momentum', nm + pct(ac.mom) + (ac.momLoss > 0 ? ' · loss ' + pct(ac.momLoss) : ''));
      row('Volatility', nm + pct(ac.volat) + (ac.rangeClimax || ac.volumeClimax ? ' · climax' : '') + (ac.contraction > 0 ? ' · contraction ' + pct(ac.contraction) : ''));
      row('Failed Cont.', ac.sweep || ac.stall > 0 ? nm + (ac.sweep ? 'sweep ' : '') + (ac.stall > 0 ? 'stall ' + pct(ac.stall) : '') : 'NO');
      row('Price Exhaust.', ac.R >= 0 ? nm + pct(ac.price) + ' · ' + priceFlags(ac.pf) : 'NO REJECTION');
    } else { row('Momentum', '—'); row('Volatility', '—'); row('Failed Cont.', '—'); row('Price Exhaust.', '—'); }
    const rsi = A.rsi[i];
    let rsiTxt = isFinite(rsi) ? rsi.toFixed(1) : '—';
    if (cb && cb.divergence) rsiTxt += ' · bear div.';
    if (cl && cl.divergence) rsiTxt += ' · bull div.';
    row('RSI', rsiTxt, rsi >= P.rsiOB ? P.bearColor : rsi <= P.rsiOS ? P.bullColor : DASH_TEXT);
    row('ADX', isFinite(A.adx[i]) ? A.adx[i].toFixed(1) + ' · +DI ' + A.diPlus[i].toFixed(0) + ' / −DI ' + A.diMinus[i].toFixed(0) : '—');
  }
  row('Order Flow Status', 'MODULE UNAVAILABLE · 0 pts' + (P.ofExclude ? ' (excluded)' : ' (counted)'), '#FFB74D');

  const sb = bull.score[i], sr = bear.score[i];
  row('Bull Score', isFinite(sb) ? sb + ' · ' + classOf(sb, P) : '—', scoreColor(sb, P, P.bullColor));
  row('Bear Score', isFinite(sr) ? sr + ' · ' + classOf(sr, P) : '—', scoreColor(sr, P, P.bearColor));

  // Signal : provisoire sur la bougie en cours, sinon dernier signal encore actif, sinon WAIT
  const lastSig = A.signals.length ? A.signals[A.signals.length - 1] : null;
  let sig = null, sigTxt = 'WAIT', sigCol = DASH_MUTED;
  if (lastSig && lastSig.provisional && P.showProvisional) {
    sig = lastSig; sigTxt = lastSig.side + ' ? · provisional (bar not closed)';
    sigCol = fade(lastSig.d > 0 ? P.bearColor : P.bullColor, 0.8);
  } else {
    const conf = lastConfirmed(A);
    if (conf && conf.outcome && conf.outcome.status === 'open') {
      sig = conf; sigTxt = conf.side + ' · confirmed ' + (i - conf.i) + ' bar(s) ago';
      sigCol = conf.d > 0 ? P.bearColor : P.bullColor;
    }
  }
  row('Signal', sigTxt, sigCol);
  if (sig) {
    row('Entry / Stop', fmtPrice(sig.entry, P) + ' / ' + fmtPrice(sig.stop, P) + ' · ' + sig.stopTicks + 't');
    row('TP1 ' + sig.tp1Name, fmtPrice(sig.tp1, P) + ' · ' + sig.tp1Ticks + 't · ' + sig.rr1.toFixed(2) + 'R');
    row('TP2 VWAP', fmtPrice(sig.tp2, P) + ' · ' + sig.tp2Ticks + 't · ' + sig.rr2.toFixed(2) + 'R');
    if (sig.tp3 !== null) row('TP3', fmtPrice(sig.tp3, P) + ' · ' + sig.tp3Ticks + 't · ' + sig.rr3.toFixed(2) + 'R');
  }

  if (P.alertRows > 0) {
    const al = A.alerts.slice(-P.alertRows).reverse();
    if (!al.length) row('Alerts', 'none', DASH_MUTED);
    for (let k = 0; k < al.length; k++) {
      const a = al[k];
      row(k === 0 ? 'Alerts' : '', a.text + ' · ' + hhmm(etMinutes(A.T[a.i])) + ' NY' + (a.live ? ' (live)' : ' · ' + (i - a.i) + ' bar(s) ago'),
        a.d > 0 ? fade(P.bearColor, 0.9) : fade(P.bullColor, 0.9));
    }
  }
  return { position: P.dashPosition, cells: rows, bg: DASH_BG, border: DASH_BORDER, textColor: DASH_TEXT, size: P.dashSize, align: 'left' };
}

function reversalText(A, P) {
  const i = A.n - 1, parts = [];
  for (let k = 0; k < 2; k++) {
    const S = A.sides[k], st = S.state;
    let t = '—';
    if (st.pending) t = 'FORMING (' + (i - st.pending.r) + '/' + P.confirmBars + ')';
    else if (st.statusBar >= i - 3 && st.status !== 'NONE') {
      t = st.status + (st.status === 'FILTERED' ? ': ' + st.filterReason : '');
    }
    parts.push(S.name + ' ' + t);
  }
  return parts.join(' · ');
}

function priceFlags(pf) {
  const f = [];
  if (pf.band) f.push('band'); if (pf.pattern) f.push('pattern'); if (pf.reentry) f.push('re-entry');
  if (pf.volume) f.push('volume'); if (pf.confirm) f.push('confirm');
  return f.length ? f.join('+') : 'weak';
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
  if (s >= P.classWatch) return '#FFB74D';
  return DASH_MUTED;
}

function buildStatsTable(A, P) {
  const st = A.stats;
  const head = { color: DASH_MUTED };
  const cells = [
    [{ text: 'SIGNAL STATISTICS', color: DASH_TITLE }, { text: 'N', color: DASH_MUTED }, { text: 'Win %', color: DASH_MUTED },
      { text: 'PF', color: DASH_MUTED }, { text: 'Exp. R', color: DASH_MUTED }, { text: 'Max DD R', color: DASH_MUTED }],
  ];
  const line = function (name, a) {
    cells.push([{ text: name, color: head.color }, String(a.n), a.n ? (100 * a.wins / a.n).toFixed(1) : '—',
      fmtPF(profitFactor(a.gw, a.gl)), a.n ? signed(a.sumR / a.n, 2) : '—', a.n ? '−' + a.ddR.toFixed(2) : '—']);
  };
  line('All (gross)', st.all); line('BUY', st.BUY); line('SELL', st.SELL);
  line('Asia', st.Asia); line('London', st.London); line('New York', st['New York']);
  const a = st.all;
  cells.push([{ text: 'Net $ (costs)', color: DASH_TITLE }, String(a.n), a.n ? (100 * a.winsNet / a.n).toFixed(1) : '—',
    fmtPF(profitFactor(a.gwNet, a.glNet)), a.n ? money(a.sumNet / a.n) : '—', a.n ? money(-a.ddNet) : '—']);
  cells.push([{ text: 'Target ' + P.evalTarget.toUpperCase() + ' · max ' + P.evalMaxBars + ' bars · stop first · open ' + st.open, color: DASH_MUTED }, '', '', '', '', '']);
  cells.push([{ text: 'Costs: $' + P.commission + ' RT + ' + P.slippageTicks + 't/side · $' + P.instrument.pointValue + '/pt (' + P.instrument.pointValueSource + ')', color: DASH_MUTED }, '', '', '', '', '']);
  cells.push([{ text: 'Data: ' + fmtDate(st.from) + ' → ' + fmtDate(st.to) + ' · ' + A.n + ' bars', color: DASH_MUTED }, '', '', '', '', '']);
  return { position: P.statsPosition, cells: cells, bg: DASH_BG, border: DASH_BORDER, textColor: DASH_TEXT, size: Math.max(7, P.dashSize - 1), align: 'right' };
}

// =============================================================================
//  AFFICHAGE : VOLET DES SCORES
// =============================================================================
function buildScorePane(A, P) {
  const n = A.n, bear = A.sides[0], bull = A.sides[1];
  const mirror = P.scoreStyle === 'mirror';
  const vb = new Array(n), vr = new Array(n);
  for (let i = 0; i < n; i++) {
    const ok = A.inSess[i] === 1 && !(P.hidePartial && A.partial[i]);
    vb[i] = ok && isFinite(bull.score[i]) ? bull.score[i] : null;
    vr[i] = ok && isFinite(bear.score[i]) ? (mirror ? -bear.score[i] : bear.score[i]) : null;
  }
  const plots = [
    { title: 'Bull exhaustion score', values: vb, color: P.bullColor, width: 2, style: mirror ? 'histogram' : 'line' },
    { title: 'Bear exhaustion score', values: vr, color: P.bearColor, width: 2, style: mirror ? 'histogram' : 'line', negativeColor: P.bearColor },
  ];
  const markers = [];
  const shown = A.signals.filter(function (s) { return !s.provisional || P.showProvisional; }).slice(-P.maxShown);
  for (let k = 0; k < shown.length; k++) {
    const s = shown[k];
    const y = s.d > 0 ? (mirror ? -s.score : s.score) : s.score;
    markers.push({ x: s.i, y: y, shape: s.d > 0 ? 'triangle-down' : 'triangle-up',
      color: s.provisional ? fade(s.d > 0 ? P.bearColor : P.bullColor, 0.4) : (s.d > 0 ? P.bearColor : P.bullColor),
      text: s.side + (s.provisional ? ' ?' : '') });
  }
  const i = n - 1;
  const sb = bull.score[i], sr = bear.score[i];
  const guides = mirror ? [P.signalMinScore, -P.signalMinScore, P.classStrong, -P.classStrong]
    : [P.classWatch, P.classPotential, P.classStrong, P.classHigh];
  return {
    plots: plots,
    markers: markers,
    range: mirror ? { min: -100, max: 100 } : { min: 0, max: 100 },
    guides: guides,
    decimals: 0,
    tables: [{
      position: 'top-left', bg: DASH_BG, border: DASH_BORDER, textColor: DASH_TEXT, size: Math.max(7, P.dashSize - 1),
      cells: [
        [{ text: 'Bull', color: P.bullColor }, isFinite(sb) ? sb + ' · ' + classOf(sb, P) : '—'],
        [{ text: 'Bear', color: P.bearColor }, isFinite(sr) ? sr + ' · ' + classOf(sr, P) : '—'],
        [{ text: 'Order Flow', color: DASH_MUTED }, { text: 'MODULE UNAVAILABLE', color: '#FFB74D' }],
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
