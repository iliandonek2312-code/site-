# Documentation technique — ILIAN EXTENSION & EXHAUSTION PRO v1.0.0

Ce document décrit **exactement** ce que calcule [`ilian_extension_exhaustion_pro.js`](../ilian_extension_exhaustion_pro.js).
Les noms entre parenthèses sont les libellés du panneau de réglages ; les valeurs sont les défauts.

## 1. Architecture

```
input.* (142 réglages)  ->  readParams()  ->  analyze()  ->  buildOverlay()   (Overlay)
                                                         \->  buildScorePane() (Separate pane)
```

- `compute(bars, inputs, hp, chart)` est une **fonction pure** des bougies et des réglages, comme
  l'exige Hyperprop (aucun état conservé entre deux exécutions).
- `analyze()` fait **une seule passe causale** : à la bougie *i*, toutes les décisions n'utilisent que
  les bougies 0..*i*. Les indicateurs (ATR, RSI, EMA, ADX) sont calculés une fois, en O(n).
- **Notation par côté.** Toutes les règles sont écrites une fois avec un sens *d* :
  *d* = +1 = extension **haute** → épuisement haussier → setup **SELL** (« BEAR ») ;
  *d* = −1 = extension **basse** → setup **BUY** (« BULL »). *X* = plus haut si *d* = +1, plus bas si
  *d* = −1. Les deux sens sont donc rigoureusement symétriques (vérifié par un test miroir).
- Bougies : `{ time, o, h, l, c, v }`. Une bougie sans volume compte pour 0 ; aucune bougie avec
  volume → arrêt avec message (une VWAP pondérée par le volume n'existe pas sans volume).

## 2. VWAP de session et bandes

Pour chaque bougie *i* de la session, prix représentatif *p_i* (VWAP · Prix retenu : hlc3) et
volume *v_i* :

- VWAP = Σ v·p / Σ v ; σ = √( Σ v·(p − VWAP)² / Σ v ) (écart-type pondéré, population).
- Calcul incrémental de West (1979), numériquement stable sur NQ (prix ≈ 20 000, σ de quelques points).
- Bandes : VWAP ± *m_k*·σ, *m* = 1 / 2 / 3 (croissants obligatoires).
- Sessions : CME Globex 18:00 → 17:00, RTH 09:30 → 16:00, ou fenêtre libre, **heure de New York**,
  changements d'heure américains calculés par règle (2e dimanche de mars, 1er dimanche de novembre),
  vérifiés contre la base IANA. La VWAP intégrée `hp.vwap` n'est pas utilisée : elle redémarre à
  minuit UTC, pas à l'ouverture CME.
- Première session chargée commencée avant les données : marquée **partielle**, non tracée, aucun
  signal ni alerte (sa VWAP serait fausse).
- Zones colorées : Hyperprop ne remplit pas entre deux courbes ; une boîte translucide par bougie et
  par zone (bandes 1-2 et 2-3), émises de la plus récente à la plus ancienne (Zones · Profondeur 600).

## 3. Extension statistique

- **σ effectif** = max(σ, 0,5 × ATR14) (Extension · Sigma plancher) : en début de session σ est
  minuscule et donnerait des écarts absurdes. Les bandes tracées gardent le vrai σ.
- **Écart de la mèche** z_ext(i) = d·(X_i − VWAP_i) / σ_eff ; **écart de clôture** z_C(i) = d·(C_i − VWAP_i) / σ_eff.
- **Extrême** *e* = bougie de plus grand z_ext parmi les 10 dernières de la session (fenêtre de recherche).
- **Niveau** (sur z_ext(e)) : < 1 NONE · ≥ 1 WEAK · ≥ 2 MODERATE · ≥ 2,5 STRONG · ≥ 3 EXTREME.
- **Vitesse** = d·(X_e − C_s) / ((e − s)·ATR_e), avec s = e − 5 (borné au début de session) : ATR par bougie.
- **Durée** = nombre de clôtures consécutives avec z_C ≥ 1 (remis à zéro à chaque session).
  Note durée = min(1, durée / 3), et **0 au-delà de 30** clôtures : une extension qui dure est acceptée,
  pas épuisée.
- **Note extension** = 0,6 × niveau/4 + 0,2 × min(1, vitesse / 0,5) + 0,2 × note durée.
- **Échauffement** : pas de signal ni d'alerte de bande pendant les 15 premières minutes de session.

## 4. Épuisement du prix (bougie de rejet)

Une bougie *i* n'est examinée que si z_ext(i) ≥ seuil faible. Éléments (chacun activable) :

| Élément | Règle exacte |
|---|---|
| Rejet de bande | d·(X_i − B_i) ≥ 0 et d·(C_i − B_i) < 0, B = VWAP + d·m·σ, m = bande de rejet (2) |
| Réintégration | clôture précédente au-delà de la bande précédente, clôture actuelle à l'intérieur (même session) |
| Pin bar | taille ≥ 0,5 ATR, mèche côté extension ≥ 50 % de la taille, corps ≤ 35 % |
| Avalement | bougie contraire au sens *d*, précédente dans le sens *d* ; ouverture au niveau ou au-delà de la clôture précédente (côté extension), clôture au niveau ou en deçà de l'ouverture précédente ; corps plus grand que le précédent ; taille ≥ 0,5 ATR |
| Volume du rejet | volume ≥ 1,5 × moyenne des 20 bougies **précédentes** (le « détecteur de vérité ») |
| Confirmation | clôture de confirmation obtenue (section 9) |

Il faut au moins un des quatre motifs (rejet de bande, réintégration, pin bar, avalement) : le volume
seul ne fait pas un rejet. **Note** = Σ poids des éléments présents / min(1, Σ poids des éléments
activés), plafonnée à 1, avec les poids bande 0,35 · motif 0,25 · réintégration 0,20 · volume 0,20 ·
confirmation 0,20. Un avalement sur la bougie de confirmation compte aussi comme motif.

## 5. Épuisement du momentum

- Momentum normalisé : mom = EMA5(C_i − C_{i−1}) / ATR_i (vitesse en ATR par bougie).
- Pic de la poussée = max d·mom sur [e − 5 ; e].
- **Perte d'impulsion** = min(1, (pic − d·mom_i) / (pic × 50 %)) ; multipliée par 1 si pic ≥ 0,25
  (impulsion forte) sinon 0,5.
- **Corps qui rétrécissent** = min(1, (1 − corps récents / corps de la poussée) / (1 − 60 %)), corps
  moyens dans le sens *d* (récents : bougies i−1 et i ; poussée : 5 bougies jusqu'à e).
- **Bougie contraire** = 1 si la bougie i clôture contre le sens *d*.
- **Note** = 0,5 × perte × force + 0,3 × corps + 0,2 × bougie contraire.

## 6. RSI et structure

RSI de Wilder (14), transformé par côté : RSI' = RSI pour *d* = +1, 100 − RSI pour *d* = −1
(seuil 70 pour SELL, 100 − 30 = 70 pour BUY).

- **Niveau** = min(1, (max RSI' sur [e − 2 ; i] − 50) / (70 − 50)).
- **Divergence** : dernier pivot *p* (3 bougies à gauche, 2 à droite) **déjà confirmé** à la bougie i,
  au plus 40 bougies avant *e* ; prix plus extrême qu'au pivot (d·X_e > d·X_p) et RSI'_e < RSI'_p − 2.
- **Retournement** = min(1, (max RSI' − RSI'_i) / 5).
- **Note** = 0,4 × niveau + 0,4 × divergence + 0,2 × retournement ; divergence désactivée :
  (0,4 × niveau + 0,2 × retournement) / 0,6.

Un pivot en *p* n'est connu qu'à *p* + 2 (bougies à droite) : la recherche respecte cette règle,
aucune divergence n'utilise le futur.

## 7. Épuisement de la volatilité et continuation ratée

**Volatilité** (fenêtre [e − 5 ; e]) :
- Climax de taille : la plus grande bougie mesure ≥ 1,8 × ATR (ATR de la bougie précédente).
- Climax de volume : une bougie ≥ 2 × volume moyen précédent.
- Contraction = min(1, (1 − taille moyenne des bougies après le climax / taille du climax) / (1 − 60 %)).
- **Note** = 0,3 × climax taille + 0,2 × climax volume + 0,5 × contraction.

**Continuation ratée** :
- Balayage : l'extrême *e* dépasse le dernier pivot confirmé, puis la clôture i revient en deçà du pivot.
- Calage : aucun nouvel extrême depuis *e* → min(1, (i − e) / 2) ; sinon 0.
- **Note** = 0,6 × balayage + 0,4 × calage.

## 8. Filtre de tendance

Quatre votes : u1 = signe(EMA20 − EMA50) ; u2 = signe(EMA20_i − EMA20_{i−3}) ; u3 = ±1 si la pente
de la VWAP sur 10 bougies dépasse ±0,3 ATR ; u4 = signe(+DI − −DI) si ADX14 ≥ 25, sinon 0.
Somme 4 = STRONG UPTREND, ≥ 2 = UPTREND, −4 = STRONG DOWNTREND, ≤ −2 = DOWNTREND, sinon RANGE.

Contre-tendance = extension **dans le sens** de la tendance (on parie contre elle) : `contre` = d × phase.
**Note tendance** = 0 si contre ≥ 2 (tendance forte), 0,4 si contre = 1, 1 sinon.
Mode *Pénaliser* : la note entre dans le score. Mode *Bloquer* : en plus, signal refusé contre une
tendance forte (ou toute tendance, réglage *Bloquer contre*). Mode *Désactivé* : module retiré du score.

## 9. Cycle de vie d'un setup

1. **Épisode d'extension** : commence quand z_ext ≥ 1 ; se termine quand la clôture revient sur la
   VWAP (z_C ≤ 0). Les alertes et la règle « un signal par extension » se réarment à ce moment.
2. **FORMING** : bougie de rejet R avec une extension au moins **modérée** (Signal · Extension
   minimale). Niveau de confirmation : plus bas de R (SELL) / plus haut de R (BUY) par défaut ;
   variantes milieu de R, clôture de R, ou aucune (signal à la clôture de R).
3. **INVALIDATED** : une bougie dépasse l'extrême de R avant la confirmation.
4. **EXPIRED** : pas de confirmation dans les 3 bougies.
5. **Confirmation** : clôture au-delà du niveau (d·(C_i − niveau) < 0) → examen des conditions
   obligatoires. Résultat **CONFIRMED** (signal) ou **FILTERED** (raison affichée).
6. Le stop d'un signal touché réarme le côté (un nouveau setup devient possible dans la même extension).

**Conditions obligatoires** d'un signal, dans l'ordre (la première manquante est la raison affichée) :

| # | Condition | Raison affichée sinon |
|---|---|---|
| 1 | Session complète (pas la session partielle du début) | `partial session` |
| 2 | 15 minutes écoulées depuis le début de session | `session warm-up` |
| 3 | Dans la plage horaire, si elle est réglée | `outside time window` |
| 4 | Extension ≥ modérée | `extension WEAK` |
| 5 | Pas bloqué par la tendance (mode Bloquer) | `blocked by trend` |
| 6 | Score ≥ 60 | `score 54 < 60` |
| 7 | Premier signal de cette extension (si activé) | `already signaled in this extension` |
| 8 | 5 bougies depuis le signal précédent | `cooldown` |
| 9 | Entrée encore du bon côté de la VWAP | `no room to VWAP` |
| 10 | R/R jusqu'à la VWAP (TP2) ≥ 1 | `R/R 0.82 < 1` |

## 10. Score /100 et classes

Chaque module donne une note *m_k* entre 0 et 1. Score = arrondi(100 × Σ w_k·m_k / Σ w_k), somme sur
les modules de poids > 0 (tendance exclue si le filtre est désactivé). **Score = 0 tant qu'aucune
extension n'existe** (niveau NONE) : il n'y a rien à épuiser.

| Module | Poids | Remarque |
|---|---|---|
| Extension VWAP | 20 | Cahier des charges initial |
| Épuisement du prix (rejet) | 20 | Cahier des charges initial (« Price Rejection ») |
| Momentum | 15 | Cahier des charges initial |
| RSI | 15 | Cahier des charges initial |
| Order Flow | 20 | **Indisponible** : 0 point ; exclu du dénominateur par défaut |
| Filtre de tendance | 10 | Cahier des charges initial |
| Épuisement de la volatilité | 10 | Module ajouté par la demande Extension & Exhaustion |
| Continuation ratée | 10 | Module ajouté par la demande Extension & Exhaustion |

Avec les défauts, le dénominateur vaut 100 (Order Flow exclu). Si *Exclure l'Order Flow* est
désactivé, le dénominateur vaut 120 et le score maximal atteignable devient 83 : c'est la lecture
littérale du cahier des charges (« 0 point »), proposée en option.

Classes : 0–39 NO SETUP · 40–59 WATCH · 60–74 POTENTIAL SETUP · 75–89 STRONG SETUP · 90–100 HIGH CONFLUENCE.
Score haussier (BULL, extension basse) et baissier (BEAR, extension haute) sont calculés séparément.

## 11. Niveaux du trade (affichés, jamais exécutés)

- **Entrée** = clôture de la bougie de signal.
- **Stop (invalidation)** = extrême de la bougie de rejet à la bougie de signal + marge (NQ 4 ticks,
  GC 3), au moins le stop minimum (NQ 8 ticks, GC 6) ; arrondi au tick **du côté prudent**.
- **TP1** = la bande la plus proche située entre l'entrée et la VWAP (au moins 1 tick de l'entrée) ;
  à défaut, mi-chemin entre l'entrée et la VWAP.
- **TP2** = VWAP ; **TP3** = bande 1 opposée (réglable : bande 2 opposée, ou aucun).
- Distances en ticks et R/R = gain / risque pour chaque objectif.

## 12. Statistiques (sans anticipation)

Pour chaque signal **confirmé** (les provisoires sont exclus), sur les bougies **closes après** le signal :

- Sortie au **stop** si le plus haut (SELL) atteint le stop ; en cas d'écart d'ouverture au-delà du
  stop, sortie à l'ouverture (pire prix). Stop et objectif dans la même bougie : **stop d'abord**.
- Sortie à l'**objectif évalué** (TP2 par défaut) au prix exact de l'objectif.
- Sortie **fin de session** (clôture de la dernière bougie de la session) si activé ; sinon sortie
  **au temps** après 60 bougies (clôture).
- Trade non résolu sur les données chargées : compté « open », exclu des statistiques.

Mesures : N, % gagnants, profit factor (Σ gains / Σ pertes en points), espérance en R (moyenne de
gain/risque), drawdown maximal en R (plus grande baisse de la courbe cumulée des R), ventilés en
total, BUY, SELL, Asie (18:00–03:00 NY), Londres (03:00–09:30), New York (09:30–17:00). Ligne nette :
résultat en dollars = points × valeur du point − commission aller-retour − 2 × glissement × valeur du tick.

Ce sont des statistiques **d'indicateur**, sur l'historique chargé par le graphique (≈ 14 jours en
1 min) : elles servent à comparer des réglages, pas à promettre un résultat. Pour une stratégie :
exécution au prix de clôture du signal, un contrat, pas de gestion de position, frais saisis par vous.

## 13. Alertes

Hyperprop ne permet pas d'alertes de script : les alertes sont **calculées et affichées** (tableau de
bord : dernières alertes avec l'heure de New York ; repères sur le graphique si activés).

| Alerte | Règle anti-répétition |
|---|---|
| Bande ±2σ touchée / ±3σ touchée | Une fois par extension ; réarmée au retour de la clôture sur la VWAP |
| Score au-dessus du seuil (75) | Une fois par extension |
| Rejet de la VWAP | Mèche à travers la VWAP, ouverture et clôture du même côté ; pause de 5 bougies |
| Signal BUY / SELL confirmé | Une par signal confirmé (jamais pour un provisoire) |

Pas d'alerte pendant l'échauffement de session ni sur la session partielle.

## 14. Absence de repaint

- La décision de la bougie *i* n'utilise que les bougies 0..*i* (passe unique, pivots confirmés,
  moyennes de volume sur les bougies précédentes).
- **Dernière bougie** (Général · Dernière bougie) : *Toujours en cours* (défaut) — la dernière bougie
  reçue est traitée comme non close ; son signal est **provisoire** et confirmé à l'arrivée de la
  bougie suivante. *Close dès son heure de fin* — la dernière bougie est close si l'heure actuelle a
  dépassé son ouverture + la durée de l'unité de temps (utile sur un marché arrêté).
- Un signal confirmé n'est jamais modifié ni supprimé par les bougies suivantes ; les statistiques
  utilisent les bougies suivantes **pour évaluer**, jamais pour décider.
- **Dépendance au début des données** (ce n'est pas une anticipation) : les moyennes récursives
  (ATR, RSI, EMA, ADX) commencent à la première bougie chargée. Si Hyperprop charge plus d'historique
  (défilement vers la gauche), leurs valeurs des premières centaines de bougies changent légèrement,
  et donc éventuellement un signal situé tout au début des données. L'effet s'éteint ensuite (EMA 50 :
  écart initial réduit à moins de 1 % environ 170 bougies après le début des données) ; la VWAP, elle, repart de zéro à chaque session et n'est
  pas concernée.
- Vérifié hors plateforme : calcul sur chaque historique tronqué = mêmes signaux confirmés et mêmes
  scores ; modification de la bougie en cours sans effet sur le passé ; sur marche aléatoire,
  espérance 0,000 R ± 0,049 sur 1 148 trades (un calcul qui verrait le futur gagnerait).

## 15. Performances

Hors plateforme (Node) : 20 000 bougies ≈ 0,12 s, 60 000 bougies ≈ 0,17 s pour un calcul complet.
Budget Hyperprop : 5 000 ms. Sorties sous les plafonds documentés : avec les défauts, 2 400 boîtes
émises (600 bougies × 4 zones), les plus récentes en premier pour que la limite de 2 000 boîtes
visibles garde la partie récente ; repères ≤ 600 par type ; 2 tableaux sur le graphique, 1 dans le
volet des scores.
