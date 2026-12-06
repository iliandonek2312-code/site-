# Documentation technique — ILIAN VWAP Mean Reversion PRO v2.0.0

Ce document décrit **chaque calcul** du script `ilian_vwap_mr_pro.js`, avec les réglages par défaut
entre parenthèses. Notations : bougie *i* = `{ time, o, h, l, c, v }` ; O, H, L, C, V ses champs ;
*d* = +1 pour le côté **SELL** (extension au-dessus de la VWAP), −1 pour le côté **BUY**. Toutes les
règles sont écrites une seule fois avec *d* : le BUY est le miroir exact du SELL (vérifié par test
en retournant les prix autour d'un axe). X = H pour *d* = +1, L pour *d* = −1 (la mèche dans le sens
de l'extension).

## 1. Contrat et exécution

- Réglages : déclarations `input.*` en tête de script (130). Point d'entrée
  `compute(bars, inputs, hp, chart)`. Le tick, la valeur du point, le symbole et l'unité de temps
  viennent de `chart` ; à défaut, d'un préréglage détecté d'après le symbole (NQ, MNQ, GC, MGC, avec
  ou sans préfixe de bourse), sinon des valeurs « Manuel ».
- Une seule passe causale sur les bougies, de la plus ancienne à la plus récente. Aucune API interdite
  par le bac à sable (pas de `window`, de réseau, de minuterie, d'`eval`…).
- Durée hors plateforme : 20 000 bougies ≈ 80 ms, 60 000 ≈ 150 ms (budget Hyperprop : 5 000 ms).
- Dernière bougie : considérée **en cours** (réglage par défaut), donc *provisoire*. Mode « horloge » :
  close dès que `time + durée de la bougie` est passé.

## 2. VWAP de session et bandes

- Session : CME Globex 18:00 → 17:00 New York (défaut), RTH 09:30 → 16:00, ou fenêtre libre (la fin
  est exclue, la fenêtre peut passer minuit). Heure de New York par la règle américaine (2e dimanche
  de mars → 1er dimanche de novembre, 02:00 locale), indépendante du fuseau de l'ordinateur.
- Prix représentatif *p_i* : hlc3 (défaut), ohlc4, hl2 ou clôture. Poids *v_i* = volume.
- VWAP_i = Σ v·p / Σ v depuis le début de la session ; σ_i = √( Σ v·(p − VWAP_i)² / Σ v ) (écart-type
  pondéré, population), calculé par l'algorithme incrémental de West (stable numériquement).
- Bandes : VWAP ± m_k·σ, m = 1 / 2 / 3 (strictement croissants, sinon erreur).
- Une session commencée avant la première bougie chargée est marquée **incomplète** : rien n'y est
  tracé (réglable) et aucun signal n'y est émis.

## 3. Écart, niveaux de surachat / survente, indicateurs auxiliaires

- ATR : Wilder (14), amorcée par la moyenne des 14 premiers *true range*.
- **σ effectif** : σ_eff = max(σ, 0,5 × ATR) quand l'ATR existe. Le plancher évite qu'au début d'une
  session, où σ est minuscule, le moindre mouvement paraisse « extrême ». Les bandes **affichées**
  utilisent σ ; les niveaux d'extension utilisent σ_eff.
- Écart de la clôture : z = (C − VWAP) / σ_eff (oscillateur, tableau). Écart de la mèche côté *d* :
  zX = d·(X − VWAP) / σ_eff ; écart de clôture côté *d* : zC = d·(C − VWAP) / σ_eff.
- Niveau d'un écart *x* : 0 `NEUTRAL` si x < 1 ; 1 `STRETCHED` si x ≥ 1 ; 2 `OVERBOUGHT / OVERSOLD`
  si x ≥ 2 ; 3 `EXTREME` si x ≥ 3 (seuils réglables, strictement croissants).
- EMA 20 et 50 (amorcées par une moyenne simple), ADX / DI de Wilder (14) comme Pine Script `ta.dmi`.
  Ces formules sont comparées bougie par bougie à des calculs de référence indépendants dans les tests.
- Moyenne de volume : moyenne des **20 bougies précédentes** (la bougie courante exclue).

## 4. Extension, rejet, configuration, confirmation

**Extension (épisode).** Commence quand zX ≥ 1 ; se termine quand une clôture revient sur la VWAP
(zC ≤ 0) ou à la fin de la session. Sert à n'émettre qu'un signal et qu'une alerte de chaque type
par extension.

**Extrême *e*.** Bougie de zX maximal parmi les 10 dernières de la session (`extLookback`).
zx = zX_e est l'extension retenue ; son niveau est celui de zx.

**Rejet sur la bougie R** (il faut zX_R ≥ 1). Bande de rejet B = VWAP + d·m·σ (m = 2 par défaut) :

| Motif | Condition (SELL ; BUY en miroir) |
|---|---|
| Mèche à travers la bande | H_R ≥ B et C_R < B |
| Réintégration | C_{R−1} ≥ B_{R−1} et C_R < B (dans la même session) |
| Pin bar | mèche haute ≥ 50 % de la bougie, corps ≤ 35 %, taille ≥ 0,5 ATR |
| Avalement | R baissière, R−1 haussière, O_R ≥ C_{R−1}, C_R ≤ O_{R−1}, corps de R plus grand, taille ≥ 0,5 ATR |

Un rejet existe si au moins un motif **activé** est présent. Le volume seul ne fait pas un rejet.

**Configuration (SETUP).** Créée sur R si le rejet existe, si le niveau de zx atteint l'extension
minimale (2 = surachat / survente par défaut) et si aucune configuration n'est déjà en attente de ce
côté. État `FORMING`. Elle devient :

- `INVALIDATED` si une bougie suivante dépasse l'extrême de R (H > H_R pour un SELL) ;
- `EXPIRED` si aucune confirmation dans les `confirmBars` (3) bougies suivantes, ou en fin de session ;
- `CONFIRMED` si une bougie de confirmation passe tous les filtres (section 6) ;
- `FILTERED` si une bougie de confirmation échoue à un filtre (raison enregistrée).

Sur la bougie **en cours**, une configuration n'est jamais tranchée : elle reste `FORMING`, le tableau
dit `CONFIRMING ?` ou `FILTERED ?`.

**Confirmation sur la bougie i > R** (SELL) :

| Mode | Condition |
|---|---|
| `break` (défaut) | C_i < L_R |
| `reversal` | C_i < O_i et C_i < (H_R + L_R) / 2 |
| `close` | C_i < C_R |
| `none` | pas de bougie de confirmation : la bougie R est elle-même candidate |

## 5. Score de conviction

Calculé à chaque bougie et pour chaque côté avec l'extrême *e*, la bougie de rejet R (la configuration
en attente, sinon la bougie courante si elle rejette, sinon aucune) et la bougie courante *i*.
clamp(x) borne x entre 0 et 1.

**Distance** : `dist = clamp((zx − 1) / (3 − 1))`.

**Intensité** = 0,4 × vitesse + 0,3 × durée + 0,3 × amplitude :
- s0 = max(début de session, e − 5) ; vitesse = clamp( d·(X_e − C_s0) / ((e − s0) × ATR_e) / 0,5 ) ;
- durée : *n* = nombre de clôtures consécutives avec zC ≥ 1 jusqu'à *e* (ou *e* − 1) ;
  score = 0 si n > 30 (extension « acceptée »), sinon clamp(n / 3) ;
- amplitude : moyenne de (H − L) sur les 5 bougies jusqu'à *e*, divisée par ATR_e ;
  score = clamp((amplitude − 1) / (1,3 − 1)).

**Rejet** (0 si aucune bougie de rejet) = somme pondérée des éléments **activés**, divisée par la somme
de leurs poids : bande traversée 0,3 ; réintégration 0,2 ; motif 0,2 (pin bar ou avalement sur R,
ou avalement sur la bougie de confirmation) ; mèche 0,3 × clamp(mèche / taille de R ÷ 0,5).

**Volume** = 0,7 × clamp((V_R / moyenne − 1) / (1,5 − 1)) + 0,3 × [une bougie de s0 à e a un volume
≥ 2,5 × sa moyenne].

**Structure** = 0,4 × balayage + 0,4 × cassure + 0,2 × calage. Pivots : un sommet en *p* est plus haut
que les 3 bougies d'avant et au moins aussi haut que les 2 d'après ; il n'est **connu** qu'à *p* + 2.
- balayage : dernier sommet connu avant *e* (au plus 40 bougies avant) ; X_e le dépasse et C_i est
  revenue en deçà ;
- cassure : dernier creux connu jusqu'à *e* (au plus 40 bougies) ; C_i clôture en dessous ;
- calage : aucun nouvel extrême depuis *e* : clamp((i − e) / 2), sinon 0.

**Delta** : `null`. Les scripts Hyperprop ne reçoivent que des bougies OHLCV ; le delta n'est ni
calculé ni estimé.

**Total** : S = round( 100 × Σ w_k·m_k / Σ w_k ) − pénalité, au minimum 0, avec
w = 20 / 15 / 25 / 15 / 15 (poids nuls ignorés). Si « Exclure le delta » est désactivé, w_delta = 10
est ajouté au dénominateur (le delta compte alors pour 0). S = 0 si le niveau de zx est 0.
Classes : 40 `WATCH`, 60 `POTENTIAL SETUP`, 75 `STRONG SETUP`, 90 `HIGH CONFLUENCE`.

**Tendance** (à la bougie i) : quatre votes de −1 à +1 : signe(EMA20 − EMA50) ; signe(EMA20_i −
EMA20_{i−3}) ; pente de la VWAP sur 10 bougies (dans la session) en ATR, ±1 au-delà de ±0,3 ;
signe(DI+ − DI−) si ADX ≥ 25, sinon 0. Somme +4 → forte hausse (+2), ≥ +2 → hausse (+1), −4 → forte
baisse (−2), ≤ −2 → baisse (−1), sinon range (0). « Contre la tendance » = d × phase.
Mode `block` : refus si d × phase ≥ 2 (forte) ou ≥ 1 (« toute tendance »). Mode `penalize` :
−25 points si ≥ 2, −10 si = 1. Mode `off` : rien.

## 6. Filtres du signal (dans l'ordre)

1. Session complète chargée (pas `partial`).
2. Au moins 15 minutes depuis le début de session.
3. Plage horaire de New York (si réglée).
4. Niveau de zx ≥ extension minimale.
5. Pas bloqué par la tendance.
6. Score ≥ 60.
7. Un seul signal par extension : refusé tant que l'extension du signal précédent n'est pas terminée,
   sauf si le stop du signal précédent a été touché.
8. Pause : au moins 5 bougies depuis le signal précédent de ce côté.
9. Niveaux calculables (entrée du bon côté de la VWAP d'au moins un demi-tick, risque > 0).
10. R/R jusqu'à TARGET 2 ≥ 1 (0 = pas de minimum).

## 7. Niveaux du trade

- Entrée = C_i. Extrême = max(H) de R à i (SELL).
- Stop = extrême + d × marge (4 ticks NQ, 3 ticks GC) ; si la distance est inférieure au stop minimum
  (8 ticks NQ, 6 GC), stop = entrée + d × minimum. Arrondi au tick **en s'éloignant** de l'entrée.
- TARGET 2 = VWAP_i, arrondie au tick **vers l'entrée**.
- TARGET 1 (`inner`, défaut) = VWAP + d·m1·σ si l'entrée est au-delà d'au moins un tick, sinon
  (entrée + VWAP) / 2 ; `next` = première bande (3, 2 puis 1) entre l'entrée et la VWAP ; `mid` =
  mi-chemin. Arrondi vers l'entrée ; si, après arrondi, T1 n'est plus du bon côté de l'entrée, T1 = T2.
- R/R = distance à l'objectif / risque ; distances aussi affichées en ticks.

## 8. Évaluation des signaux (statistiques)

Pour chaque signal **confirmé**, sur les bougies closes **suivantes** seulement, de i + 1 à i + 60 :

- fin de session (option) : sortie à la clôture de la dernière bougie de la session ;
- stop touché (H ≥ stop pour un SELL) : sortie au stop, ou à l'ouverture si elle est déjà au-delà ;
  vérifié **avant** l'objectif (hypothèse prudente quand les deux sont dans la même bougie) ;
- objectif touché : sortie à l'objectif ;
- 60 bougies sans issue : sortie à la clôture de la 60e ;
- pas encore d'issue sur les bougies closes : `open` (non compté).

Mode `split` (défaut) : moitié à T1 ; si T1 est atteint, la seconde moitié a un stop au prix d'entrée
et vise T2 (T2 dans la même bougie que T1 : atteint). Points = moyenne des deux moitiés.
R = points / risque. Net $ = points × valeur du point − commission − 2 × glissement × tick × valeur
du point. Agrégats : nombre, % gagnants (points > 0), facteur de profit, espérance en R, drawdown
maximal de la courbe cumulée en R et en dollars ; total, BUY, SELL, Asia (18:00–03:00 New York),
London (03:00–09:30), New York (09:30–17:00).

## 9. Alertes

Hyperprop ne permet pas d'alerte de script : les alertes sont listées dans le tableau (et en repères
carrés en option). Types : `BAND2` / `BAND3` (mèche au-delà de la bande, une fois par extension),
`SETUP` (configuration créée), `SIGNAL` (signal confirmé, jamais sur la bougie en cours), `SCORE`
(score ≥ 75, désactivée par défaut, une fois par extension). Aucune alerte pendant les 15 premières
minutes de session ni sur une session incomplète. Une alerte levée sur la bougie en cours est marquée
`(live)`.

## 10. Absence de repaint : ce qui est garanti et testé

| Garantie | Test |
|---|---|
| Valeurs des bougies 0…i indépendantes des bougies > i | préfixes de longueur *k* : signaux confirmés, scores des bougies closes et issues des configurations identiques au calcul complet |
| La bougie en cours ne modifie rien de confirmé | 30 variantes aléatoires de la dernière bougie |
| Le signal provisoire = la décision qui sera confirmée si la bougie clôture ainsi | comparaison provisoire / final sur chaque préfixe |
| Aucune lecture du futur | marche aléatoire pure (6 × 15 000 bougies, 861 trades) : espérance −0,017 R (erreur type 0,056) en sortie T2, −0,046 R (0,047) en sortie partagée ; une lecture du futur donnerait une espérance nettement positive |

Seule exception connue : les moyennes récursives (ATR, EMA, ADX) dépendent du point de départ des
données. Un signal situé dans les toutes premières heures de l'historique chargé peut donc changer
quand Hyperprop charge plus d'historique (défilement vers la gauche). L'effet disparaît après
quelques centaines de bougies ; ce n'est pas une anticipation.
