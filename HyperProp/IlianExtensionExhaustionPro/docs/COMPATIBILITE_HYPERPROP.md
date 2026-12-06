# Rapport de compatibilité Hyperprop — ILIAN EXTENSION & EXHAUSTION PRO

Ce rapport répond à la section 1 de la demande (« analyse technique préalable ») et indique, fonction
par fonction, ce qui est **natif**, ce qui est **adapté** et ce qui est **impossible** sur Hyperprop,
avec l'architecture retenue. Il ne repose que sur la documentation officielle ; rien n'y est supposé.

**Sources (lues intégralement, décembre 2026)** — documentation officielle
[docs.hyperprop.com/indicators](https://docs.hyperprop.com/indicators) : pages *Custom indicators*
(overview), *Inputs*, *Plots and drawings*, *Tables*, *Chart context*, *TA helpers*, *Other
timeframes*, *Limits*, *Porting from Pine Script*, *Examples* ; index `docs.hyperprop.com/llms.txt`.

**Ce que je n'ai pas pu vérifier** : je n'ai pas accès à votre terminal. L'enregistrement du script
dans Hyperprop, le rendu exact (polices, couleurs translucides, position des bulles) et le
comportement en temps réel restent à confirmer avec le [protocole de validation](PROTOCOLE_VALIDATION.md).

## 1. Analyse technique de la plateforme

| Point demandé | Constat (documentation officielle) |
|---|---|
| Environnement de développement | Éditeur intégré au terminal web : **Indicators → My scripts → Create script**. Erreurs de compilation et d'exécution affichées en rouge dans le volet, sans casser le graphique. Scripts synchronisés sur les autres appareils, application mobile comprise. |
| Langage | **Hyperprop Script = JavaScript standard** (pas Pine Script, pas NinjaScript, pas de C#). Exécution synchrone uniquement. |
| Système d'indicateurs | Réglages déclarés en tête de script (`input.int/float/bool/color/string/select/source`), une fonction pure `compute(bars, inputs, hp, chart)` qui reçoit **toutes** les bougies et renvoie tout ce qu'il faut dessiner. Aucun modèle « bougie par bougie », **aucun état conservé** entre deux exécutions. |
| API disponibles | `hp.*` : moyennes, ATR, RSI, régression, VWAP, VWAP ancrée, pivots, croisements ; `chart` : symbole, bourse, marché, description, unité de temps, **taille du tick**, **valeur du point** ; `request.bars` : autres unités de temps ou symboles (4 séries). Sorties : `plots`, `boxes`, `labels`, `lines`, `markers`, `bg`, `tables`, `range`, `guides`, `decimals`. |
| Import / déploiement | **Copier-coller** du code dans *Create script*, choix **Overlay** ou **Separate pane**, puis *Save & add to chart*. Pas de compilation externe, pas d'installation de fichier. |
| Formats de fichiers | **Aucun format d'import documenté** (pas de .zip, pas d'export NinjaTrader, pas de fichier de paquet). Le livrable « installable » est donc le fichier `.js`, dont on colle le contenu. |
| Données historiques | Bougies du graphique, de la plus ancienne à la plus récente : `{ time: Date, o, h, l, c, v? }`. Profondeur par défaut : **≈ 14 jours en 1 min** (et unités construites sur le 1 min, dont le 5 min), 180 jours en 1 h ; remonter le graphique charge plus d'historique et relance le script. |
| Temps réel | Le script est relancé à chaque tick ; la dernière bougie est la bougie en cours. Budget : 5 000 ms pour un calcul complet, 2 × le dernier calcul (≥ 1 000 ms) pour une mise à jour ; au-delà, nouvel essai sur les **2 000 dernières bougies**. |
| Volume | `v` **facultatif** (`v?`) : présent sur les contrats à terme en pratique, mais non garanti par le contrat. |
| Bid / Ask, transactions, carnet | **Non fournis aux scripts.** Les scripts ne reçoivent que des bougies OHLCV. |
| Tableaux de bord | `tables` : jusqu'à 20 tableaux de 100 lignes × 20 colonnes, **9 positions fixes**, fond, bordure, couleur et taille du texte, couleur par cellule. Pas de déplacement à la souris ni de redimensionnement interactif documentés. |
| Alertes | **Non supportées depuis un script** (équivalent Pine `alertcondition` absent). Les alertes de prix sont une fonction séparée du terminal. |
| Sandbox | Pas de `window`, `document`, stockage, réseau, `eval`, `new Function`, `import()`, timers ni `async`. JavaScript standard, `console`, `performance.now()`, `Intl.DateTimeFormat`. |
| Non supporté | Remplissage entre deux courbes (`fill`), recoloration des bougies (`barcolor`, `plotcandle`), alertes de script. |

**Conclusion de l'analyse** : un indicateur **natif** est réalisable en Hyperprop Script pour toute la
partie calcul, signaux, niveaux, tableau de bord et statistiques. Trois fonctions demandées ne le sont
pas telles quelles (remplissage, alertes, order flow) : elles sont traitées en section 3.

## 2. Matrice de compatibilité des fonctions demandées

| Fonction demandée | Statut | Implémentation |
|---|---|---|
| VWAP de session | **Natif** | Moteur propre (sessions CME à 18:00 New York, RTH, fenêtre libre). `hp.vwap` n'est pas utilisé : il redémarre à minuit UTC |
| Bandes σ ±1 / ±2 / ±3, affichage / couleur / épaisseur par bande | **Natif** | `plots` + 21 réglages |
| Zones colorées entre bandes (image de référence NQ) | **Adapté** | Pas de `fill` : une boîte translucide `rgba()` par bougie et par zone |
| Statistical Extension Detector | **Natif** | Section 3 de la documentation technique |
| Momentum / Price / Volatility Exhaustion, Failed Continuation | **Natif** | Sections 4 à 7 |
| Volume sur la mèche de rejet (« truth detector ») | **Natif** | Volume de la bougie de rejet ≥ 1,5 × moyenne : composante du score |
| Filtre de tendance EMA / ADX / pente VWAP | **Natif** | Section 8 |
| Order Flow (delta, déséquilibres bid/ask, absorption) | **Impossible** | **MODULE UNAVAILABLE**, 0 point, jamais simulé (section 3.3) |
| Scores Bullish / Bearish Exhaustion /100, classes | **Natif** | Section 10 ; volet séparé (`plots`, `range` 0–100, `guides`) |
| Signaux BUY / SELL / WAIT à la clôture, provisoire en cours de bougie | **Natif** | Passe causale ; dernière bougie traitée comme en cours |
| Repères BEAR / BULL REJECTION (image de référence) | **Natif** | `markers` triangle + texte, au-dessus / au-dessous de la bougie |
| Étiquettes de signal | **Natif** | `labels` (bulle au-dessus du plus haut / au-dessous du plus bas) |
| TP1 / TP2 / TP3, invalidation, ticks, R/R | **Natif** | `lines` + `labels` ; tick et valeur du point lus dans `chart` |
| Dashboard | **Natif, avec limite** | `tables` : 9 positions + taille du texte. « Déplaçable / redimensionnable » à la souris : **non documenté** |
| Alertes configurables sans répétition | **Adapté** | Calculées et affichées (tableau, repères) ; notification impossible depuis un script (section 3.2) |
| Statistiques (N, % gagnants, PF, espérance, drawdown, par session, frais) | **Natif, avec limite** | `tables` ; limitées à l'historique chargé (≈ 14 jours en 1 min) |
| NQ / MNQ / GC / MGC, 1 min et 5 min | **Natif** | Reconnaissance par `chart.symbol` / `chart.description`, tick et valeur du point par `chart` |
| Pas de repaint | **Natif** | Vérifié par tests (préfixes, bougie en cours modifiée, marche aléatoire) |
| Passage d'ordres | **Hors périmètre** | Interdit par la demande ; impossible depuis un script de toute façon |

## 3. Limitations précises et architecture proposée

### 3.1 Remplissage entre les bandes

**Limitation** : « Filling between two plots (Pine `fill`) » figure dans la liste *Not supported*.
**Architecture** : pour chaque bougie récente, une boîte de largeur une bougie entre deux bandes,
couleur `rgba()` translucide (la documentation recommande `rgba()` pour les zones). Les boîtes sont
émises de la plus récente à la plus ancienne, car Hyperprop rend au plus 2 000 boîtes **visibles** dans
l'ordre fourni. Réglages : zones 1-2 et 2-3 / 2-3 seules / aucune, profondeur (600 bougies par défaut).
Résultat : zones identiques à l'image de référence sur la partie récente ; au-delà de la profondeur,
seules les lignes restent.

### 3.2 Alertes

**Limitation** : « Alerts from scripts (Pine `alertcondition`) » n'est pas supporté ; un script ne
peut rien envoyer (pas de réseau, pas de notification).
**Architecture** :
1. Le script calcule les cinq alertes demandées (±2σ, ±3σ, rejet de la VWAP, BUY / SELL confirmé,
   score au-dessus du seuil) avec la règle anti-répétition, et les affiche dans le tableau de bord
   (texte, heure de New York, ancienneté) et, en option, en repères sur le graphique.
2. Pour être **notifié**, poser une **alerte de prix du terminal** (fonction native, séparée des
   scripts) sur le niveau affiché : bande ±2σ, STOP ou TP2 d'un signal. Ce réglage est manuel.
3. Si Hyperprop ajoute un jour les alertes de script, les événements sont déjà produits au bon endroit
   du code (`pushAlert`) : il suffira de les brancher.

### 3.3 Order Flow

**Limitation** : les scripts ne reçoivent que des bougies OHLCV ; ni bid/ask, ni transactions, ni
carnet d'ordres. Delta, déséquilibres, absorption ou VWAP « tick-based » sont donc incalculables.
**Architecture** : conformément au cahier des charges, le module n'est **pas simulé**. Il est affiché
`MODULE UNAVAILABLE · 0 pts`. Par défaut son poids est **retiré du dénominateur** (le score reste sur
100 avec les modules disponibles) ; le réglage *Exclure l'Order Flow* permet la lecture littérale
« compté 0 point » (score maximal 83). L'indice de volume disponible (volume de la bougie de rejet,
climax de volume) est utilisé, mais n'est **pas** présenté comme de l'order flow.

### 3.4 VWAP « Bar-Based »

**Limitation** : sans transactions, la VWAP est calculée avec un prix représentatif par bougie
(hlc3 par défaut). C'est une approximation de la VWAP transaction par transaction ; l'écart est plus
faible en 1 min qu'en 5 min. L'étape V2 du protocole de validation la compare à la VWAP intégrée
d'Hyperprop.

### 3.5 Tableau de bord « déplaçable et redimensionnable »

**Limitation** : un tableau Hyperprop est ancré à l'une des 9 positions ; aucun déplacement à la souris
n'est documenté. **Architecture** : position (9 choix) et taille du texte réglables, contenu complet ou
compact, statistiques dans un second tableau positionnable séparément.

### 3.6 Profondeur d'historique et statistiques

**Limitation** : ≈ 14 jours en 1 min ; au-delà de 5 000 ms de calcul, seules les 2 000 dernières
bougies seraient calculées. **Architecture** : calcul en une passe (60 000 bougies ≈ 0,2 s hors
plateforme, très loin du budget) ; la plage de données exacte est affichée sous les statistiques ; pour
plus d'échantillon, utiliser le 5 min ou remonter le graphique (Hyperprop recharge et relance le script).

### 3.7 Persistance des signaux

**Limitation** : aucun état n'est conservé entre deux exécutions. **Architecture** : les signaux ne
sont pas mémorisés mais **recalculés** de façon déterministe et causale à chaque exécution ; un signal
d'une bougie close est donc toujours identique (prouvé par les tests de préfixes). C'est la méthode
recommandée par la documentation (« replaying your rules over the series inside `compute` »).

## 4. Points de vigilance

- **Budget de calcul** : l'ancienne page d'aide publique d'Hyperprop
  (*Write your own indicator with Hyperprop Scripts*) mentionnait une limite d'**une seconde** ; la
  documentation technique actuelle indique **5 000 ms**. Les deux sont respectées largement (≈ 0,2 s
  hors plateforme pour 60 000 bougies ; un navigateur peut être 2 à 3 fois plus lent).
- **Volume facultatif** : sur un symbole sans volume, l'indicateur s'arrête avec un message clair au
  lieu d'afficher une VWAP fausse.
- **Couleurs translucides et bulles** : `rgba()` et les ancrages `up` / `down` / `right` sont
  documentés ; leur rendu exact est à confirmer visuellement (protocole, étape V1).
- **Dernière bougie** : par défaut, la dernière bougie reçue est toujours considérée en cours. Un
  signal n'est donc confirmé qu'à l'arrivée du premier tick de la bougie suivante, ce qui est le
  comportement voulu (aucun signal confirmé ne peut disparaître). Le mode *Close dès son heure de fin*
  est proposé pour un marché arrêté.
- **Aucune fonction non documentée** n'est utilisée ; les helpers `hp.*` ne sont pas nécessaires
  (formules recalculées et testées contre les définitions de Pine / Wilder).
