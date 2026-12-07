# ILIAN VWAP Mean Reversion PRO — Hyperprop Script (v2.0.0)

Indicateur de **retour à la VWAP** pour le scalping des futures **NQ / MNQ** et **GC / MGC**
(1 min et 5 min), qui s'exécute directement sur les graphiques du terminal **Hyperprop**. Il repère
les moments où le prix s'éloigne trop de sa VWAP de session, attend un **rejet** sur une bande puis
une **bougie de retournement**, note la situation sur **100** et propose deux objectifs :
**TARGET 1** = bande intermédiaire, **TARGET 2** = VWAP.

> **Statut : conforme au contrat officiel Hyperprop Script
> ([docs.hyperprop.com/indicators](https://docs.hyperprop.com/indicators)), testé hors plateforme
> (27 groupes de tests), PAS ENCORE exécuté sur votre terminal.** Je n'y ai pas accès : le
> [protocole de validation](docs/PROTOCOLE_VALIDATION.md) liste ce qu'il faut vérifier.
>
> Aucun ordre n'est passé, aucune API externe, aucune licence. Aucun réglage n'est « optimisé » :
> ce sont des valeurs de départ prudentes, et l'indicateur affiche lui-même les statistiques qui
> permettent de les juger. Il ne prédit rien et ne garantit aucune performance.

**L'aperçu ChatGPT** que vous m'avez envoyé (lien `chatgpt.com/s/i_…`) n'a pas pu être lu : la page
ne renvoie qu'une coquille vide sans l'image. L'affichage ci-dessous suit donc vos références
précédentes (VWAP grise, zones rouges / vertes translucides, repères de rejet). Collez l'image
directement dans la conversation et j'alignerai l'apparence dessus.

![Aperçu simulé : signal BUY confirmé, niveaux du trade, tableau de bord et statistiques](docs/apercu_simule_signal.png)

*Aperçu **simulé** : dessin de la vraie sortie de `compute()` sur des bougies NQ 1 min synthétiques,
pas une capture d'Hyperprop (polices, marges et position exacte des étiquettes y seront différentes).*

## 1. Ce que fait l'indicateur

| Demande | Réalisation |
|---|---|
| 1. VWAP de session automatique | VWAP pondérée par le volume, session CME Globex 18:00 → 17:00 New York (ou RTH, ou fenêtre libre) ; heure d'été / d'hiver gérée sans dépendre de votre ordinateur |
| 2. Bandes ±1 / ±2 / ±3 σ | Écart-type pondéré par le volume ; multiples, couleurs, épaisseurs et styles réglables ; zones translucides au-delà de ±2σ |
| 3. Extension excessive | Écart de la mèche en σ, **vitesse** de la poussée, **durée** au-delà de ±1σ, **amplitude** des bougies |
| 4. Surachat / survente relatifs à la VWAP | `NEUTRAL`, `STRETCHED` (±1σ), `OVERBOUGHT / OVERSOLD` (±2σ), `EXTREME` (±3σ) ; oscillateur en σ dans un volet séparé |
| 5. Rejet sur les bandes | Mèche à travers la bande et clôture à l'intérieur, réintégration après une clôture dehors, pin bar, avalement |
| 6. Confirmation par bougie de retournement | Par défaut : clôture au-delà de l'extrême opposé de la bougie de rejet, dans les 3 bougies |
| 7. Filtre de tendance | EMA 20 / 50, pente de l'EMA, pente de la VWAP, ADX : **bloque** les signaux contre une tendance forte |
| BUY / SELL | BUY = extension baissière + rejet + confirmation ; SELL = l'inverse, règles strictement symétriques |
| TARGET 1 / TARGET 2 | Bande ±1σ (réglable) / VWAP, arrondis au tick du côté prudent |
| Score /100 | Distance, intensité, rejet, volume, structure ; **delta indisponible dans Hyperprop** (section 9), jamais simulé |
| Pas de repaint, pas d'anticipation | Décision de la bougie *i* avec les bougies 0…*i* seulement ; signal figé à la clôture |
| Formation ≠ confirmé | `SETUP n/3` (en formation), `SELL 72` (confirmé), `SELL 72 ?` (bougie pas encore close) |

## 2. Fichiers

| Fichier | Rôle |
|---|---|
| [`ilian_vwap_mr_pro.js`](ilian_vwap_mr_pro.js) | **L'indicateur à coller dans Hyperprop** (130 réglages) |
| [`docs/DOCUMENTATION_TECHNIQUE.md`](docs/DOCUMENTATION_TECHNIQUE.md) | Toutes les formules et règles, pour vérifier chaque chiffre affiché |
| [`docs/PROTOCOLE_VALIDATION.md`](docs/PROTOCOLE_VALIDATION.md) | Vérifications à faire sur votre terminal |
| [`tests/test_vwap_mr_pro.js`](tests/test_vwap_mr_pro.js) | Tests hors plateforme (Node 18+, aucune dépendance) : `node tests/test_vwap_mr_pro.js` |
| [`outils/ilian_vwap_bandes.js`](outils/ilian_vwap_bandes.js) | Outil léger : VWAP + bandes seulement, sans signaux (ancienne étape 1) ; tests : `node tests/test_vwap_bandes.js` |

## 3. Installation (5 minutes)

**Indicateur principal (sur le graphique des prix)**

1. Terminal web Hyperprop : **Indicators → My scripts → Create script**.
2. Effacer le modèle, coller **tout** le contenu de `ilian_vwap_mr_pro.js`.
3. Choisir **Overlay**.
4. Nommer le script `ILIAN VWAP MR PRO`, puis **Save & add to chart** sur NQ, MNQ, GC ou MGC en
   **1 min** ou **5 min**.

**Volets séparés (facultatifs, sous le graphique)**

5. **Create script** une seconde fois, coller **le même code**, choisir **Separate pane**,
   **Save & add to chart**.
6. Dans les réglages de ce second indicateur, **Général · Affichage** :
   *Volet séparé : écart à la VWAP en σ* (oscillateur de surachat / survente) **ou**
   *Volet séparé : scores de conviction BUY et SELL*. Pour avoir les deux, ajoutez le script une
   troisième fois.

Un réglage invalide ou des bougies sans volume arrêtent le script avec un message rouge qui commence
par `ILIAN VWAP MR :` : il ne trace jamais de valeurs fausses.

## 4. Lecture du graphique

![Aperçu simulé : configuration BUY en formation et signal provisoire sur la bougie en cours](docs/apercu_simule_formation.png)

*Même graphique simulé, une bougie plus tôt : la bougie de confirmation n'est pas close.*

| Élément | Signification |
|---|---|
| Ligne grise épaisse | VWAP de session |
| Lignes rouges (au-dessus) / vertes (au-dessous) | Bandes ±1σ (pointillés), ±2σ, ±3σ |
| Zone rouge / verte translucide | Surachat / survente : entre ±2σ et ±3σ (« Zones · Remplissage » pour ajouter 1 à 2 ou tout masquer) |
| `▼ SELL SETUP 1/3` / `▲ BUY SETUP 1/3` | **Configuration en formation** : rejet vu sur cette bougie, confirmation attendue (1re des 3 bougies permises). Disparaît si elle est invalidée ou expire |
| `… SETUP 0/3 ?` | Le rejet est sur la bougie en cours : rien n'est acquis avant sa clôture |
| `SELL 72` / `BUY 68` (étiquette pleine) | **Signal confirmé** à la clôture de la bougie de retournement, avec son score. Ne bouge plus jamais |
| `SELL 72 ?` (étiquette pâle) | **Provisoire** : la bougie en cours remplit les conditions, mais elle n'est pas close |
| Petit triangle pâle sans texte | Bougie de rejet d'un signal confirmé |
| Lignes ENTRY / STOP / T1 / T2 | Niveaux du dernier signal, avec distances en ticks et R/R ; s'arrêtent à la sortie évaluée |
| Cercles gris `INVALID` / `EXPIRED` / `FILTERED` | Configurations échouées (masquées par défaut : « Repères · Configurations échouées ») |

**Tableau de bord** (en haut à droite) :

| Ligne | Contenu |
|---|---|
| Market | Symbole · unité de temps · session et tranche (Asia, London, New York) ; `warm-up` pendant les 15 premières minutes ; orange hors session ou si l'unité de temps n'est ni 1 ni 5 min |
| VWAP / Deviation / Zone | VWAP, écart de la clôture en σ et en ticks, zone de surachat / survente |
| Trend | `STRONG UPTREND` … `STRONG DOWNTREND` et le mode du filtre ; orange en tendance forte |
| Setup | `SELL FORMING 1/3`, `BUY CONFIRMING ?`, `SELL INVALIDATED`, `BUY FILTERED: score 52 < 60`… |
| Conviction | Score du côté le plus étiré et sa classe (`WATCH`, `POTENTIAL SETUP`, `STRONG SETUP`, `HIGH CONFLUENCE`) |
| Delta | `N/A · no bid/ask in Hyperprop` (section 9) |
| Signal | `SELL ? · provisional`, `BUY 68 · confirmed 3 bar(s) ago` tant que le trade évalué est ouvert, sinon `WAIT` |
| Entry / Stop, Target 1, Target 2 | Prix, ticks et R/R du signal affiché |
| Alerts | Les 2 dernières alertes (bande 2 ou 3 touchée, configuration, signal) avec l'heure de New York |

Contenu **complet** (« Tableau · Contenu ») : détail du score (Dist, Int, Rej, Vol, Str et pénalité de
tendance), volume du rejet, structure (sweep, shift, stall), ADX et DI.

**Statistiques** (en bas à gauche) : nombre de signaux, % gagnants, facteur de profit, espérance en R,
drawdown maximal en R, total, BUY, SELL (et par session en mode complet), ligne nette de frais en dollars.

**Volet oscillateur** : écart de la clôture à la VWAP en σ, histogramme rouge au-dessus / vert
au-dessous, zones de surachat / survente, lignes guides 0, ±1, ±2, ±3, triangles aux signaux.

![Aperçu simulé du volet oscillateur](docs/apercu_simule_oscillateur.png)

**Volet des scores** : scores de conviction BUY et SELL de 0 à 100 (deux courbes, ou miroir : BUY en
haut, SELL en bas), lignes guides des classes, triangles aux signaux.

## 5. Règles du signal

Pour un **SELL** (le BUY est le miroir exact : bas au lieu de hauts, bandes basses…) :

1. **Extension** : la mèche haute atteint au moins +1σ (seuil de tension). Une extension dure
   jusqu'au retour d'une clôture sur la VWAP.
2. **Rejet** sur la bougie R, au moins un des éléments activés : mèche au-dessus de la bande +2σ
   avec clôture sous la bande ; clôture précédente au-dessus de la bande et clôture de R
   en dessous ; pin bar (mèche haute ≥ 50 % de la bougie, corps ≤ 35 %) ; avalement baissier.
   Pin bar et avalement doivent mesurer au moins 0,5 ATR. Le volume seul ne suffit jamais.
3. **Extension minimale** : la mèche la plus haute des 10 dernières bougies est à **+2σ ou plus**
   (surachat). Sinon, pas de configuration. → La configuration `SELL SETUP` apparaît.
4. **Confirmation** dans les **3 bougies** suivantes : une clôture **sous le bas de R**.
   - Un nouveau plus haut au-dessus de la mèche de R avant cela **invalide** la configuration.
   - Sans confirmation après 3 bougies, elle **expire**.
5. **Filtres** sur la bougie de confirmation, dans cet ordre (le premier qui échoue est affiché comme
   raison) : session complète chargée ; 15 minutes depuis le début de session ; plage horaire (si
   réglée) ; extension minimale ; **tendance** (pas de SELL en forte hausse) ; **score ≥ 60** ; un seul
   signal par extension (sauf si le stop du précédent a été touché) ; pause de 5 bougies après un
   signal ; place jusqu'à la VWAP ; **R/R jusqu'à la VWAP ≥ 1**.
6. Tout est rempli : **SELL** à la clôture de la bougie de confirmation, entrée = cette clôture.

Autres modes de confirmation (« Confirmation · Bougie de retournement ») : bougie de couleur opposée
clôturant sous le milieu de R ; clôture sous la clôture de R ; aucune (signal à la clôture de R,
plus tôt mais plus fragile).

## 6. Score de conviction /100

Chaque composante vaut de 0 à 1 ; le score est la moyenne pondérée × 100, arrondie. Formules exactes :
[documentation technique](docs/DOCUMENTATION_TECHNIQUE.md#5-score-de-conviction).

| Composante | Poids | Ce qui est mesuré |
|---|---|---|
| Distance à la VWAP | 20 | Mèche la plus éloignée des 10 dernières bougies, en σ : 0 à +1σ, 1 à +3σ |
| Intensité de l'extension | 15 | Vitesse (40 %), durée au-delà de ±1σ (30 % ; **0 au-delà de 30 clôtures** : une extension acceptée ne se retourne plus), bougies amples (30 %) |
| Rejet du prix | 25 | Bande traversée (30 %), réintégration (20 %), pin bar ou avalement (20 %), taille de la mèche (30 %) |
| Volume | 15 | Volume de la bougie de rejet ÷ moyenne des 20 précédentes (70 % ; plein à 1,5×), climax ≥ 2,5× dans la poussée (30 %) |
| Structure de marché | 15 | Balayage du dernier sommet de pivot puis clôture revenue dessous (40 %), cassure du dernier creux de pivot (40 %), aucun nouvel extrême depuis (20 %) |
| Delta | 10 | **Indisponible** : exclu du total par défaut ; si vous le comptez, il vaut 0 |

- Hors extension (aucune mèche au-delà de ±1σ dans la fenêtre), le score vaut **0**.
- Mode de tendance « pénaliser » : −25 points contre une tendance forte, −10 contre une tendance.
- Classes : < 40 `NO SETUP`, 40 `WATCH`, 60 `POTENTIAL SETUP`, 75 `STRONG SETUP`, 90 `HIGH CONFLUENCE`.
- Le score est **prudent** : sur données synthétiques, les signaux se situent entre 60 et 80 ; un
  score ≥ 90 demande que tout soit présent (rejet complet, volume, balayage **et** cassure de structure).

## 7. Stop et objectifs (affichés, jamais exécutés)

| Niveau | Règle |
|---|---|
| ENTRY | Clôture de la bougie du signal |
| STOP | Extrême du rejet jusqu'au signal + marge (NQ 4 ticks, GC 3 ticks) ; au moins 8 ticks (NQ) / 6 ticks (GC) |
| TARGET 1 | **Bande ±1σ** ; si l'entrée est déjà en deçà, mi-chemin vers la VWAP (« Objectifs · TARGET 1 » : aussi première bande vers la VWAP, ou mi-chemin) |
| TARGET 2 | **VWAP** à la bougie du signal |

Les niveaux sont arrondis au tick **du côté prudent** (stop plus loin, objectifs plus proches de
l'entrée). Le tick et la valeur du point viennent du graphique Hyperprop ; à défaut, du préréglage
NQ / MNQ / GC / MGC détecté d'après le symbole.

## 8. Confirmé, en formation, provisoire : pas de repaint

- La décision sur la bougie *i* n'utilise **que** les bougies 0…*i*. Les pivots de structure ne sont
  connus que 2 bougies après leur sommet ; la moyenne de volume n'utilise que les bougies précédentes.
- **Signal confirmé** = décidé à la clôture d'une bougie : il ne change plus, ni au rechargement, ni
  quand de nouvelles bougies arrivent.
- **Configuration en formation** = un **état**, pas un signal : elle annonce qu'une confirmation est
  attendue et peut échouer. Avec « Repères · Configurations échouées » activé, son issue (invalidée,
  expirée, filtrée) reste visible dans l'historique.
- **Bougie en cours** : un signal qui s'y forme est marqué `?` et pâle ; le tableau dit
  `provisional (bar not closed)`. L'alerte de signal, les statistiques et les états « confirmé » ne
  le prennent pas en compte avant la clôture ; une alerte de bande ou de configuration levée sur la
  bougie en cours est marquée `(live)`. Hyperprop ne dit pas au script si la dernière bougie est close : par
  défaut elle est toujours considérée en cours (« Général · Dernière bougie »).
- Les tests le vérifient : le calcul sur les *k* premières bougies donne exactement les mêmes signaux
  confirmés, scores et issues de configurations que le calcul complet ; modifier la bougie en cours ne
  change aucun signal confirmé ; une marche aléatoire pure ne donne aucune espérance positive (une
  lecture du futur en donnerait une).

## 9. Limites d'Hyperprop (documentées) et solutions retenues

| Demande | Limite | Solution |
|---|---|---|
| Confirmation par le **delta** | Les scripts reçoivent des bougies OHLCV : ni bid / ask, ni transactions, ni delta | Composante affichée `N/A`, exclue du score par défaut, **jamais simulée** (un delta estimé à partir des bougies serait une invention) |
| **Alertes** | Un script Hyperprop ne peut pas envoyer d'alerte ni de notification | Alertes affichées dans le tableau (et en repères si activé) ; pour être prévenu, posez une alerte de prix du terminal sur les niveaux STOP / T2 affichés |
| **Remplissage** entre deux bandes | Pas de `fill` | Une boîte translucide par bougie et par zone (400 dernières bougies par défaut, sous la limite de 2 000 boîtes visibles) |
| VWAP exacte | Pas de transactions : VWAP calculée avec un prix par bougie (hlc3) | Approximation fidèle en 1 min ; un peu moins en 5 min |
| Historique | ≈ 14 jours en 1 min | Statistiques sur l'historique chargé seulement ; plus de jours en 5 min |
| Couleur des bougies | Pas de `barcolor` | Repères et étiquettes |

## 10. NQ, GC et unités de temps

Les valeurs par défaut conviennent aux quatre contrats en 1 min. Suggestions de départ (non optimisées,
à juger avec les statistiques) :

| Contexte | Réglages à essayer |
|---|---|
| NQ / MNQ 1 min | Défauts |
| GC / MGC 1 min | Défauts ; « Signal · Plage horaire » `03:00-12:00` si vous ne tradez que Londres et New York |
| 5 min (NQ ou GC) | `confirmBars` 2, `cooldownBars` 3, `evalMaxBars` 24, `extLookback` 6 |
| Plus de signaux | Extension minimale *Tension*, score minimum 50, R/R minimum 0,8 |
| Moins de signaux | Extension minimale *Extrême*, score minimum 70, « Tendance · Bloquer contre » *Toute tendance* |

## 11. Statistiques

- Chaque signal confirmé est suivi bougie par bougie **après** sa clôture (sans anticipation).
- Sortie par défaut : **moitié à TARGET 1**, stop ramené au prix d'entrée, **moitié à TARGET 2**. Aussi :
  tout à T1, tout à T2.
- Hypothèses prudentes : stop et objectif dans la même bougie → stop d'abord ; ouverture au-delà du
  stop → sortie à l'ouverture ; sortie à la fin de la session ; sortie au bout de 60 bougies.
- Net de frais : glissement d'un tick par côté par défaut ; **réglez votre commission** (« Stats ·
  Commission aller-retour »).
- Moins de 30 signaux : ne rien conclure. Un résultat ne compte que s'il reste positif net de frais
  sur NQ **et** GC et dans plusieurs sessions.

## 12. Réglages

Tous les réglages sont dans le panneau de l'indicateur (préfixe = groupe). Les principaux :

| Groupe | Réglages (défaut) |
|---|---|
| Général | Affichage (graphique / oscillateur / scores) ; Préréglage instrument (auto) ; Dernière bougie (toujours en cours) |
| Manuel | Tick 0,25 ; valeur du point 20 $ ; marge du stop 4 ticks ; stop minimum 8 ticks — seulement si le graphique ne fournit pas le tick et que le symbole n'est pas reconnu |
| VWAP | Session (Globex) ; fenêtre libre 08:20–13:30 New York ; prix (hlc3) ; écarts-types 1 / 2 / 3 ; couper entre deux sessions ; masquer la session incomplète ; couleur `#B2B5BE`, épaisseur 2 |
| Bandes ±1 / ±2 / ±3 | Afficher ; couleurs haute / basse ; épaisseur (1 / 1 / 2) ; style (pointillés / continu / continu) |
| Zones | Remplissage (au-delà de ±2σ) ; profondeur 400 bougies ; quatre couleurs |
| Extension | ATR 14 ; σ plancher 0,5 ATR ; 15 min depuis le début de session ; seuils 1 / 2 / 3 σ ; fenêtre de l'extrême 10 ; vitesse sur 5 bougies, forte à 0,5 ATR / bougie ; durée 3 à 30 clôtures ; bougies amples 1,3 ATR |
| Rejet | Bande de rejet (2) ; quatre motifs activables ; pin bar 50 % / 35 % ; taille minimale 0,5 ATR |
| Confirmation | Bougie de retournement (cassure) ; 3 bougies maximum |
| Volume | Moyenne 20 ; volume élevé 1,5× ; climax 2,5× |
| Structure | Pivots 3 / 2 ; recul maximal 40 bougies ; 2 bougies sans nouvel extrême |
| Tendance | Filtre (bloquer) ; contre une tendance forte ; pénalités 25 / 10 ; EMA 20 / 50 ; ADX 14, seuil 25 ; pente VWAP sur 10 bougies, 0,3 ATR |
| Score | Poids 20 / 15 / 25 / 15 / 15 / 10 ; exclure le delta ; classes 40 / 60 / 75 / 90 |
| Signal | Score minimum 60 ; extension minimale (surachat / survente) ; R/R minimum 1 ; pause 5 bougies ; un seul signal par extension ; plage horaire (vide) ; afficher le provisoire |
| Objectifs | Lignes du trade (dernier signal) ; TARGET 1 (bande ±1) ; longueur 20 bougies |
| Repères | Texte (BUY / SELL et score) ; configurations en formation ; rejet des signaux ; configurations échouées (non) ; 300 par type ; couleurs BUY `#26A69A` / SELL `#EF5350` |
| Tableau / Stats | Position, taille, contenu compact ou complet ; sortie évaluée, durée maximale 60, sortie en fin de session, commission 0, glissement 1 tick |
| Alertes | Bande 2, bande 3, configuration, signal (oui) ; score au-dessus de 75 (non) ; 2 lignes ; repères (non) |
| Volet | Oscillateur (histogramme) ; couleur ; scores (deux courbes / miroir) |

Seuils incohérents (bandes ou seuils non croissants, multiples ≤ 1…) → message `ILIAN VWAP MR :`.

## 13. Relation avec les autres indicateurs ILIAN

- **ILIAN Extension & Exhaustion PRO** ([`../IlianExtensionExhaustionPro/`](../IlianExtensionExhaustionPro/README.md))
  mesure l'**épuisement** (momentum, RSI, volatilité, continuation ratée). VWAP MR PRO est centré sur
  le **retour à la VWAP** : rejet sur bande, bougie de retournement, objectifs bande intermédiaire / VWAP.
  Ils partagent le même moteur de VWAP, de sessions et d'indicateurs (mêmes formules, mêmes tests de
  référence) ; les utiliser ensemble double les informations à l'écran, choisissez-en un comme
  indicateur principal.
- **ILIAN Market Map PRO** ([`../IlianMarketMapPro/`](../IlianMarketMapPro/README.md)) : le **complément
  visuel** (profil de volume de séance, POC, VWAP, zones Supply / Demand), sans signal. Pour un
  graphique comme la capture NQ 5 min : réglez ici **VWAP · Session = RTH** (comme Market Map) et
  décochez **VWAP · Afficher la VWAP** (Market Map dessine déjà la VWAP) ; décochez aussi les
  **Bandes ±1 / ±2 / ±3 · Afficher** pour un écran épuré, les signaux restent actifs.
- **Outil léger** [`outils/ilian_vwap_bandes.js`](outils/ilian_vwap_bandes.js) : VWAP et bandes seules
  (27 réglages), utile pour comparer avec la VWAP intégrée d'Hyperprop.
- Version NinjaTrader 8 (VWAP de l'étape 1) : [`../../NinjaTrader8/IlianVwapMeanReversionPro/`](../../NinjaTrader8/IlianVwapMeanReversionPro/README.md).
