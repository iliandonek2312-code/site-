# ILIAN EXTENSION & EXHAUSTION PRO — indicateur natif Hyperprop

Indicateur d'**extension statistique et d'épuisement** autour de la VWAP de session, pour
**NQ / MNQ** et **GC / MGC**, en **1 min** et **5 min**. Écrit en **Hyperprop Script** (le
JavaScript des indicateurs du terminal Hyperprop), selon la documentation officielle
[docs.hyperprop.com/indicators](https://docs.hyperprop.com/indicators). Aucun NinjaScript, aucun
logiciel tiers, aucun ordre envoyé.

> **Statut : v1.0.0 — complet et testé hors plateforme (23 groupes de tests, tous réussis),
> PAS ENCORE exécuté sur votre terminal.** Je n'ai pas accès à Hyperprop : je ne peux pas
> affirmer que le script s'y enregistre sans erreur tant que le
> [protocole de validation](docs/PROTOCOLE_VALIDATION.md) n'a pas été fait. Le code suit
> strictement le contrat documenté et n'utilise aucune fonction non documentée.
>
> **Aucun réglage n'est « optimisé ».** Les statistiques affichées par l'indicateur servent à
> juger les réglages sur vos propres données ; les chiffres obtenus sur données synthétiques
> pendant les tests ne disent rien de la performance réelle.

![Aperçu simulé du graphique](docs/apercu_simule_graphique.png)

*Aperçu **simulé** : sortie réelle de `compute()` sur des données NQ 1 min synthétiques, dessinée
par un petit moteur de rendu écrit pour les tests. Ce n'est **pas** une capture d'Hyperprop : polices,
proportions et superpositions seront différentes sur le terminal.*

## 1. Livrables

| # | Livrable demandé | Fichier |
|---|---|---|
| 1 | Code source | [`ilian_extension_exhaustion_pro.js`](ilian_extension_exhaustion_pro.js) (un seul fichier, 142 réglages) |
| 2 | Fichiers d'installation acceptés par Hyperprop | Le même fichier : Hyperprop n'a **pas de format d'import** ; un script se **colle** dans *Create script* (section 2) |
| 3 | Instructions d'intégration | Section 2 ci-dessous |
| 4 | Documentation technique | [`docs/DOCUMENTATION_TECHNIQUE.md`](docs/DOCUMENTATION_TECHNIQUE.md) |
| 5 | Paramètres NQ et GC | Section 5 ci-dessous |
| 6 | Protocole de validation | [`docs/PROTOCOLE_VALIDATION.md`](docs/PROTOCOLE_VALIDATION.md) |
| 7 | Rapport de compatibilité | [`docs/COMPATIBILITE_HYPERPROP.md`](docs/COMPATIBILITE_HYPERPROP.md) |
| — | Tests hors plateforme | [`tests/test_extension_exhaustion.js`](tests/test_extension_exhaustion.js) : `node tests/test_extension_exhaustion.js` (Node 18+, aucune dépendance) |

## 2. Installation (5 minutes)

**Indicateur principal (sur le graphique des prix)**

1. Terminal web Hyperprop : **Indicators → My scripts → Create script**.
2. Effacer le modèle, coller **tout** le contenu de `ilian_extension_exhaustion_pro.js`.
3. Choisir **Overlay**.
4. Nommer le script `ILIAN E&E PRO`, puis **Save & add to chart** sur un graphique NQ, MNQ, GC
   ou MGC en **1 min** ou **5 min**.

**Volet des scores (facultatif, sous le graphique)**

5. **Create script** une seconde fois, coller **le même code**, choisir **Separate pane**, nommer
   `ILIAN E&E PRO — Scores`, **Save & add to chart**.
6. Dans les réglages de ce second indicateur : **Général · Affichage = Volet séparé**.

Le script se synchronise ensuite sur vos autres appareils, application mobile comprise
(fonction standard des scripts Hyperprop). En cas d'erreur, Hyperprop affiche un message rouge
dans le volet : les messages de l'indicateur commencent par `ILIAN E&E :`.

## 3. Ce qui s'affiche

![Aperçu simulé du volet des scores](docs/apercu_simule_scores.png)

| Élément | Rendu |
|---|---|
| VWAP de session | Ligne grise |
| Bandes ±1 / ±2 / ±3 σ | Lignes rouges au-dessus, vertes au-dessous ; chaque bande se masque, se colore et s'épaissit séparément |
| Zones d'extension | Remplissage translucide rouge (au-dessus) et vert (au-dessous) entre les bandes 1-2 et 2-3 |
| Bougie de rejet | ▼ **BEAR REJECTION** au-dessus de la bougie / ▲ **BULL REJECTION** au-dessous |
| Signal confirmé | Étiquette **BEAR EXHAUSTION 78** (SELL) au-dessus du plus haut / **BULL EXHAUSTION 78** (BUY) au-dessous du plus bas — ou `SELL 78` / `BUY 78` |
| Signal provisoire | Même étiquette, pâle, suivie de `? (provisional)` : bougie pas encore close |
| Niveaux du trade | Lignes ENTRY, STOP, TP1, TP2 (VWAP), TP3 avec prix, distance en ticks et R/R |
| Tableau de bord | Instrument, Timeframe, Session, VWAP, Deviation, Trend Bias, Extension Status, Reversal Status, Momentum, Volatility, Failed Cont., Price Exhaust., RSI, ADX, Order Flow Status, Bull Score, Bear Score, Signal, niveaux, dernières alertes |
| Statistiques | N, % gagnants, profit factor, espérance en R, drawdown maximal en R : total, BUY, SELL, Asie, Londres, New York, et ligne nette de frais en dollars |
| Volet des scores | Score d'épuisement haussier (vert) et baissier (rouge), 0 à 100, ou en miroir (−100 à +100) |

Ces choix suivent vos images de référence : bougie à longue mèche = rejet, entrée sous le bas de
la bougie de rejet (vente) avec stop au-dessus de la mèche, objectif vers le niveau suivant (ici la
VWAP), volume élevé sur la mèche comme « détecteur de vérité » (composante *volume* du score).
Libellés du graphique et du tableau en anglais, comme sur votre capture NQ 1 min ; réglages en français.

## 4. Lecture d'un setup

1. **Extension** : le prix s'éloigne de la VWAP (écart mesuré en σ). Niveau WEAK / MODERATE /
   STRONG / EXTREME selon l'écart, la vitesse et la durée.
2. **Rejet** : une bougie traverse la bande de rejet (±2σ par défaut) puis clôture à l'intérieur,
   ou forme une pin bar / un avalement contraire. Repère `BEAR / BULL REJECTION`, setup **FORMING**.
3. **Confirmation** : dans les 3 bougies suivantes, une clôture **sous le bas** de la bougie de
   rejet (vente) ou **au-dessus du haut** (achat). Si le plus haut (vente) est dépassé avant :
   setup **INVALIDATED**.
4. **Signal** : à la clôture de la bougie de confirmation, si toutes les conditions obligatoires
   sont remplies (score ≥ 60, extension au moins modérée, filtre de tendance, R/R ≥ 1 jusqu'à la
   VWAP, pas de signal récent…). Sinon le tableau affiche **FILTERED** et la raison.
5. **Trade proposé** (jamais exécuté) : entrée = clôture du signal, stop = extrême du rejet +
   marge, TP1 = bande intermédiaire, TP2 = VWAP, TP3 = bande opposée.

Un signal confirmé ne change plus jamais. Sur la bougie en cours, le signal éventuel est
**provisoire** : il peut disparaître avant la clôture.

## 5. Paramètres NQ et GC

L'instrument est reconnu par son symbole (`NQ…`, `MNQ…`, `GC…`, `MGC…`) ou sa description. **Le
graphique fait foi** : si Hyperprop fournit la taille du tick et la valeur du point
(`chart.tickSize`, `chart.pointValue`), ce sont elles qui sont utilisées ; le préréglage ne sert que
de repli et pour la marge du stop.

| Paramètre | NQ | MNQ | GC | MGC | Rôle |
|---|---|---|---|---|---|
| Tick (repli) | 0,25 | 0,25 | 0,10 | 0,10 | Arrondi des niveaux, distances en ticks |
| Valeur du point (repli) | 20 $ | 2 $ | 100 $ | 10 $ | Statistiques nettes en dollars |
| Marge du stop au-delà de la mèche | 4 ticks (1 pt) | 4 ticks | 3 ticks (0,30 $) | 3 ticks | Stop = extrême du rejet + marge |
| Stop minimum | 8 ticks (2 pts) | 8 ticks | 6 ticks (0,60 $) | 6 ticks | Évite un stop collé au prix |

Les valeurs de tick et de point sont les spécifications des contrats CME / COMEX. Les marges de
stop sont des **choix prudents de départ**, pas des valeurs optimisées. Tous les autres réglages
sont exprimés en σ, en ATR ou en bougies, donc **identiques pour NQ et GC** : c'est voulu, pour
qu'un même réglage se compare d'un marché à l'autre.

**Points de départ par unité de temps** (à vérifier avec les statistiques, pas optimisés) :

| Réglage | 1 min (défaut) | 5 min (suggestion) | Pourquoi |
|---|---|---|---|
| Extension · Minutes minimum depuis le début de session | 15 | 30 | Sur 5 min, 15 minutes = 3 bougies : σ n'est pas encore stable |
| Rejet · Bougies maximum pour confirmer | 3 | 2 | 2 bougies de 5 min = 10 minutes |
| Signal · Pause après un signal | 5 | 3 | Même durée approximative |
| Stats · Durée maximale d'un trade | 60 | 24 | ≈ 1 h et 2 h |

Session : **CME Globex** (18:00 → 17:00 heure de New York) par défaut pour NQ et GC. Pour ne
trader que la séance principale : **RTH** (09:30 → 16:00) pour NQ, **fenêtre libre 08:20 → 13:30**
pour GC (COMEX), ou garder Globex et régler **Signal · Plage horaire** (ex. `09:30-11:30`).

## 6. Réglages (142, en 25 groupes)

Les réglages sont déclarés en tête du script (`input.*`) : Hyperprop génère le panneau. Chaque
réglage a une clé fixe : renommer un libellé ne fait pas perdre les valeurs. Détail et formules :
[documentation technique](docs/DOCUMENTATION_TECHNIQUE.md).

| Groupe | Principaux réglages (défaut) |
|---|---|
| Général | Affichage (graphique / volet des scores), Préréglage (auto), Dernière bougie (toujours en cours) |
| Manuel | Tick, valeur du point, marge et stop minimum, si l'instrument n'est pas reconnu |
| VWAP, Bande haute / basse 1-3 | Session (Globex), fenêtre libre, prix par bougie (hlc3), bandes 1 / 2 / 3, affichage, couleur et épaisseur de chaque ligne |
| Zones | Remplissage (bandes 1-2 et 2-3), profondeur (600 bougies), 4 couleurs |
| Extension | ATR 14, σ plancher 0,5 ATR, échauffement 15 min, seuils 1 / 2 / 2,5 / 3 σ, vitesse, durée |
| Rejet | Bande de rejet (2), 4 motifs activables, pin bar, taille minimale, volume ×1,5, confirmation (clôture au-delà de l'extrême), 3 bougies |
| Momentum, RSI, Structure | Lissage 5, impulsion forte, perte visée ; RSI 14, 70 / 30, divergence, retournement ; pivots 3 / 2 |
| Volatilité, Continuation ratée | Climax 1,8 ATR / volume ×2, contraction ; 2 bougies sans nouvel extrême |
| Tendance | Pénaliser / bloquer / désactivé, EMA 20 / 50, ADX 14 / 25, pente de la VWAP |
| Score | 8 poids (20/20/15/15/20/10/10/10), exclusion de l'Order Flow, seuils 40 / 60 / 75 / 90 |
| Signal | Score minimum 60, extension minimale modérée, R/R ≥ 1, pause 5, un signal par extension, plage horaire, provisoire |
| Objectifs, Repères | TP3 (bande 1 opposée), lignes de trade, texte des signaux, rejets, invalidations, couleurs |
| Tableau, Stats | Position (9 choix), taille, complet / compact ; objectif évalué (TP2), durée, sortie en fin de session, commission, glissement |
| Alertes | 5 types activables, seuil de score 75, nombre affiché, repères |
| Volet scores | Deux courbes ou miroir |

## 7. Limites (détail dans le [rapport de compatibilité](docs/COMPATIBILITE_HYPERPROP.md))

- **Order Flow : MODULE UNAVAILABLE.** Les scripts Hyperprop ne reçoivent que des bougies (OHLCV) :
  ni bid/ask, ni transactions, ni delta. Le module n'est pas simulé : 0 point, exclu du total par
  défaut (réglable).
- **Alertes affichées, pas notifiées.** Hyperprop ne permet pas aux scripts de déclencher une alerte.
  Les alertes sont calculées, sans répétition, et affichées dans le tableau de bord (et en repères si
  activé). Pour une notification : alerte de prix manuelle du terminal sur le niveau affiché.
- **VWAP « Bar-Based ».** Calculée avec un prix par bougie, pas transaction par transaction.
- **Historique.** En 1 min, Hyperprop charge environ 14 jours : les statistiques portent sur cette
  période (plus en 5 min, ou en remontant le graphique).
- **Tableau de bord** : 9 positions et taille du texte réglables ; il ne se déplace pas à la souris
  (les tableaux Hyperprop sont ancrés).

## 8. Tests hors plateforme

`node tests/test_extension_exhaustion.js` charge le script **tel qu'il sera collé** (déclarations
`input.*` simulées) et vérifie notamment : VWAP et σ contre un calcul de référence indépendant ;
ATR, RSI, EMA, ADX contre les formules de référence ; sessions et changements d'heure ; scénario
SELL construit à la main (signal, stop, objectifs, résultat) et son miroir BUY exact ; invalidation ;
filtre de tendance ; normalisation du score ; **absence de repaint** (chaque historique tronqué donne
les mêmes signaux confirmés) ; bougie en cours modifiée ; **absence d'anticipation** (sur 1 148 trades
en marche aléatoire, espérance 0,000 R ± 0,049) ; sorties NQ / GC en 1 et 5 min dans les limites
d'Hyperprop ; 60 000 bougies en ≈ 0,2 s (budget Hyperprop : 5 000 ms).
