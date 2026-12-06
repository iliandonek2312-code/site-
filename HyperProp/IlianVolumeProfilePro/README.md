# ILIAN Volume Profile PRO — Hyperprop Script

Profil de volume par session et analyse des réactions du prix sur les niveaux de volume, pour les
graphiques du terminal **Hyperprop** (NQ / MNQ, GC / MGC, 1 à 5 min). Même principe que
[ILIAN VWAP MR PRO](../IlianVwapMeanReversionPro/README.md) : un fichier JavaScript à coller dans
**Indicators → My scripts → Create script**, aucun ordre passé, aucune API externe, aucune licence.

> **Statut : conforme au contrat officiel Hyperprop Script ([docs.hyperprop.com/indicators](https://docs.hyperprop.com/indicators)),
> testé hors plateforme (39 tests), PAS ENCORE exécuté sur votre terminal.** Je n'y ai pas accès :
> la section 9 décrit la vérification à faire.
> Aucun réglage n'est « optimisé » : les poids du score sont des points de départ, et le mode
> score affiche lui-même les statistiques qui permettent de les juger.

## 1. Ce que fait l'indicateur

| Demande | Ce qui est calculé | Où le voir |
|---|---|---|
| Volume Profile par session | Profil de chaque séance (CME 18:00 → 17:00 heure de New York, RTH ou fenêtre libre), lignes de `rowTicks` ticks | Niveaux ci-dessous (voir la limite 7.2 pour l'histogramme) |
| POC, VAH, VAL | De la **séance en cours** (évolutifs, bougie par bougie) et de la **séance précédente** | Lignes « POC/VAH/VAL séance » et « … précédent » |
| HVN / LVN | Nœuds de fort volume (hors nœud du POC) et creux entre deux nœuds, de la séance précédente | Lignes « HVN 1..3 », « LVN 1..3 » |
| Naked POC | POC d'une séance passée jamais retouché depuis la fin de la séance suivante | Lignes « POC nu 1..8 », tracées jusqu'à la bougie du retest |
| Historique des POC non retestés | Tous les POC nus en mémoire, avec leur date | Légende : nombre, plus proche au-dessus / au-dessous |
| Réactions sur les niveaux | Contact puis rejet confirmé à la clôture, sur POC nu, POC/VAH/VAL précédents, HVN, LVN | Panneau score |
| Rejets du Value Area | 4 cas distincts (section 4.2) | Panneau score, légende |
| Réintégrations dans la valeur | Règle des 80 % : retour accepté dans la zone de valeur après une sortie | Panneau score, légende |
| Zones de faible acceptation | Zones des LVN ; entrée du prix dans une zone | Ligne grise du panneau score, légende |
| Scoring des réactions | Score /100 de chaque événement, composantes détaillées section 5 | Panneau score (barres vertes / rouges) |
| Alertes | Dernière alerte (score ≥ seuil, sans répétition) | Légende du panneau score (voir limite 7.3) |

**Un code, deux indicateurs.** Le réglage **Mode** choisit la sortie :
- `levels` : les niveaux, **sur le graphique des prix** ;
- `score` : les réactions et leur score, de −100 à +100, dans **un panneau séparé**.

## 2. Installation

1. **Indicators → My scripts → Create script**, coller tout `ilian_volume_profile_pro.js`, choisir
   **Overlay**, nom `ILIAN VP — Niveaux`, **Save & add to chart**. Le réglage **Mode** vaut
   « Niveaux sur le graphique » par défaut.
2. **Create script** une deuxième fois, coller **le même code**, choisir **Separate pane**, nom
   `ILIAN VP — Score`, **Save & add to chart**, puis dans le panneau de réglages de l'indicateur :
   **Mode = Score des réactions**.
3. **Taille du tick** : laisser `auto`. Le script prend alors le tick fourni par le graphique
   (`chart.tickSize`), et seulement s'il est inconnu le déduit des prix (section 7.5).
4. Pour voir la **forme** du profil, ajouter aussi le **Volume Profile intégré** d'Hyperprop (section 7.2).

## 3. Calcul du profil et des niveaux

**Profil estimé à partir des bougies.** Pour chaque bougie, le volume est réparti à parts égales sur
tous les ticks entre son plus bas et son plus haut (`distribution = uniform`), puis regroupé par
lignes de `rowTicks` ticks. Variante `typical` : tout le volume au prix typique (H+B+C)/3.

**POC** : ligne de plus fort volume. En cas d'égalité : la plus proche du centre du profil, puis la plus
basse. Prix affiché = **milieu de la ligne** (avec 4 ticks par ligne sur NQ : x,375 ; avec un nombre
impair de ticks, un prix de tick exact).

**Zone de valeur (VA)** : en partant du POC, on ajoute le côté le plus chargé, **deux lignes à la fois**
(méthode Market Profile, `vaMethod = pairs`) ou une à une (`single`), jusqu'à `valueAreaPct` % du
volume (70 %). Égalité : les deux côtés. **VAH** = prix le plus haut de la ligne du haut, **VAL** = prix
le plus bas de la ligne du bas.

**HVN / LVN** : profil lissé sur `smoothRows` lignes. Un nœud est un sommet local d'au moins
`hvnMinPct` % du plus haut sommet. Deux nœuds séparés par un creux peu marqué (creux > `lvnMaxPct` %
du plus petit des deux) n'en font qu'un. Les creux restants sont les **LVN** ; leur **zone de faible
acceptation** = lignes contiguës sous ce seuil. Le nœud qui contient le POC n'est pas répété en HVN.
Les HVN sont classés par volume, les LVN par profondeur.

**POC nu** : à la fin de chaque séance complète, son POC entre dans l'historique. Il est **retesté**
dès qu'une bougie le touche (plus bas ≤ POC ≤ plus haut, tolérance `nakedTouchTicks`). Le POC de la
séance qui vient de finir est d'abord affiché comme « POC précédent » ; il devient « POC nu » à la fin
de la séance suivante s'il n'a pas été touché. Tracé jusqu'à la bougie du retest incluse ; au-delà de
`nakedSlots` POC nus, le plus ancien n'est plus tracé (il reste dans l'historique de la légende et dans
l'analyse).

## 4. Analyse

Toutes les distances sont en **multiples de l'ATR** (moyenne du vrai range des `atrLength` bougies
**précédentes**) : les mêmes réglages s'appliquent au NQ et au GC, en 1 ou 5 min.

### 4.1 Réaction sur un niveau

1. **Contact** : la bougie touche le niveau (± `touchAtr` × ATR) alors que la clôture précédente était
   nettement d'un côté. Ce côté donne le sens attendu (au-dessus → support → acheteur).
2. **Confirmation** : dans les `confirmBars` bougies (contact inclus), une **clôture** à au moins
   `reactAtr` × ATR du niveau, du côté d'origine → événement, daté de la bougie de confirmation.
3. **Cassure** : une clôture à `breakAtr` × ATR de l'autre côté annule le contact (aucun événement).
4. Pas de nouvel événement sur le même niveau dans le même sens avant `cooldownBars` bougies.

Niveaux surveillés : POC nus, POC / VAH / VAL de la séance précédente, HVN, LVN.

### 4.2 Rejets du Value Area (VAH / VAL de la séance précédente)

| Libellé | Situation | Sens |
|---|---|---|
| Rejet de la valeur au-dessus du VAH | Prix au-dessus de la valeur, revient toucher le VAH, repart vers le haut : la valeur est refusée | Acheteur |
| Rejet de la valeur sous le VAL | Symétrique sous le VAL | Vendeur |
| Échec de sortie au-dessus du VAH | Prix dans la valeur, sort au-dessus du VAH en cours de bougie, reclôture dans la valeur | Vendeur |
| Échec de sortie sous le VAL | Symétrique sous le VAL | Acheteur |
| Rejet du VAH / VAL depuis la valeur | Le prix bute sur le bord sans le dépasser | Vers l'intérieur |

### 4.3 Réintégration dans la valeur (règle des 80 %)

Le prix est hors de la zone de valeur précédente (**ouverture** de séance hors valeur, ou
`minOutsideBars` clôtures consécutives dehors), puis clôture **`acceptBars` fois de suite** à
l'intérieur → « Réintégration de la valeur par le haut, cible VAL » (vendeur) ou « par le bas, cible
VAH » (acheteur). Un simple aller-retour de quelques bougies hors de la valeur ne compte pas.

### 4.4 Zones de faible acceptation

Zones des LVN de la séance précédente. Le panneau score trace une ligne grise (valeur 10) tant que la
clôture est dans une zone ; l'**entrée** dans une zone est un événement (non noté : c'est un contexte,
le prix y passe en général vite).

## 5. Score des réactions (/100)

Score = moyenne pondérée de notes entre 0 et 1, ramenée sur 100. Poids modifiables en haut du script
(`REACTION_WEIGHTS`, `REENTRY_WEIGHTS`, `LEVEL_WEIGHTS`).

**Réactions et rejets du Value Area**

| Composante | Poids | Note |
|---|---|---|
| Niveau | 30 | POC nu 1,0 · POC précédent 0,9 · VAH / VAL 0,8 · HVN 0,65 · LVN 0,5 |
| Confluence | 20 | Autres niveaux à moins de `confluenceAtr` × ATR : 0 → 0 ; 1 → 0,6 ; 2 et plus → 1 |
| Rejet | 20 | Mèche de la bougie de contact du côté du rejet / range de la bougie |
| Volume | 15 | Volume de la bougie de contact / volume moyen : 1× → 0 ; `volRatioMax`× (2) → 1 |
| Rapidité | 15 | Confirmation sur la bougie de contact → 1 ; sur la dernière bougie permise → 0,3 |

**Réintégrations**

| Composante | Poids | Note |
|---|---|---|
| Ouverture hors valeur | 35 | 1 si la séance a ouvert de ce côté (règle des 80 % classique), sinon 0 |
| Temps hors valeur | 15 | Bougies dehors / (2 × `minOutsideBars`), plafonné à 1 |
| Volume | 20 | Volume moyen des bougies de réintégration / volume moyen |
| Marge jusqu'à la cible | 30 | Distance jusqu'au bord opposé / (0,6 × largeur de la valeur), plafonné à 1 |

**Alertes** : événements validés de score ≥ `alertThreshold` (70), par catégorie activable
(`alertReactions`, `alertValueArea`, `alertReentry`, `alertLowAcceptance`). Chaque événement est
unique (délai `cooldownBars` par niveau et par sens) : une réaction ne produit qu'une alerte.

### Statistiques affichées (vérification objective)

Pour chaque événement validé : le prix atteint-il **+`evalTargetAtr` ATR** (2) dans le sens attendu
**avant −`evalStopAtr` ATR** (1), dans les `evalBars` (30) bougies suivantes ? Les deux dans la même
bougie = perte (hypothèse prudente). La légende donne, pour score ≥ seuil et < seuil : nombre
d'événements, % gagnants, gains / pertes / sans issue.

- Avec +2 / −1, **33 % de gagnants = résultat nul** (hors frais). Une note ne vaut quelque chose que
  si le groupe « score ≥ seuil » fait nettement mieux que 33 % **et** mieux que le groupe « < seuil ».
- Moins de 30 événements : « échantillon trop petit », ne rien conclure.
- Ce sont des statistiques **d'indicateur** : clôture de la bougie de confirmation, sans frais ni
  glissement, sur les bougies chargées dans le graphique. Pas un backtest de stratégie.
- Contrôle fait hors plateforme : sur une marche aléatoire de 87 000 bougies, les événements gagnent
  34,5 % contre 34,8 % pour des entrées au hasard. C'est le résultat attendu d'un calcul qui ne
  regarde pas le futur (sur un marché sans mémoire, aucun signal ne doit faire mieux que le hasard).

## 6. Réglages

Les 64 réglages sont déclarés dans le script (`input.*`) : Hyperprop les affiche dans le panneau de
l'indicateur, avec des libellés en français regroupés par préfixe (« Profil · », « POC nus · »,
« Réactions · », « Réintégration · », « Alertes · », « Stats · »). La colonne « Nom » est la clé
interne de chaque réglage (celle de `DEFAULTS`). Les nombres décimaux sont de vrais champs numériques
bornés. Un réglage invalide arrête le script avec un message `ILIAN VP : …` affiché en rouge.

| Nom | Défaut | Rôle |
|---|---|---|
| `mode` | `levels` | `levels` (niveaux, graphique des prix) ou `score` (panneau séparé) |
| `session`, `customStart`, `customEnd` | `globex`, `08:20`, `13:30` | Comme la VWAP : `globex` 18:00 → 17:00, `rth` 09:30 → 16:00, `custom` (heure de New York) |
| `tickSize` | `auto` | `auto` = tick du graphique ; sinon 0.25 (NQ, MNQ), 0.1 (GC, MGC) |
| `rowTicks` | 4 | Hauteur d'une ligne du profil en ticks (NQ : 1 point ; GC : 0,40 $) |
| `distribution` | `uniform` | `uniform` ou `typical` |
| `valueAreaPct` | 70 | % du volume dans la zone de valeur |
| `vaMethod` | `pairs` | `pairs` (2 lignes à la fois) ou `single` |
| `smoothRows`, `hvnMinPct`, `lvnMaxPct` | 5, 15, 50 | Détection des HVN / LVN |
| `hvnCount`, `lvnCount`, `nakedSlots` | 3, 3, 8 | Nombre de lignes HVN, LVN, POC nus (max 10, 10, 20) |
| `nakedTouchTicks` | 0 | Tolérance de retest d'un POC nu |
| `showDevPoc`, `showDevVa`, `showPrevPoc`, `showPrevVa`, `showHvn`, `showLvn`, `showNaked`, `showInfo` | vrai | Affichage de chaque groupe ; `showInfo` = lignes de texte de la légende |
| `hideSessionConnector`, `hidePartialSession` | vrai | Pas de trait vertical aux changements ; rien pour une séance commencée avant les données |
| `atrLength` | 20 | ATR (moyenne simple du vrai range des bougies précédentes) |
| `touchAtr`, `reactAtr`, `breakAtr` | 0.15, 0.6, 0.4 | Contact, réaction confirmée, cassure (× ATR) |
| `confirmBars`, `cooldownBars` | 3, 15 | Délai de confirmation ; délai entre deux événements d'un même niveau |
| `confluenceAtr` | 0.5 | Rayon de confluence (× ATR) |
| `volLookback`, `volRatioMax` | 20, 2 | Volume moyen ; rapport donnant la note volume maximale |
| `minOutsideBars`, `acceptBars` | 5, 3 | Réintégration |
| `alertThreshold` | 70 | Seuil d'alerte et des lignes guides ±70 du panneau |
| `alertReactions`, `alertValueArea`, `alertReentry`, `alertLowAcceptance` | vrai, vrai, vrai, faux | Catégories d'alertes |
| `showProvisional` | faux | Montrer les événements de la bougie en cours (non validés, peuvent disparaître) |
| `evalBars`, `evalTargetAtr`, `evalStopAtr` | 30, 2, 1 | Statistiques |
| `maxBars` | 0 | Secours si le calcul est trop lent : n'analyser que les N dernières bougies |
| Couleurs / épaisseurs | — | `devPocColor`, `devVaColor`, `devWidth`, `pocColor`, `pocWidth`, `vaColor`, `vaWidth`, `hvnColor`, `lvnColor`, `nodeWidth`, `nakedColor`, `nakedWidth`, `bullColor`, `bearColor`, `lowAcceptColor`, `scoreWidth`, `infoColor` |

## 7. Limites (à lire)

1. **Profil approché.** Sans volume par prix, la répartition du volume dans chaque bougie est une
   hypothèse : le POC et la zone de valeur peuvent s'écarter de ceux d'un profil construit transaction
   par transaction. Cet écart n'a pas pu être mesuré ici (pas de données réelles) : V2 le mesure contre
   le Volume Profile intégré. Utilisez le **1 min** ; en 5 min, chaque bougie couvre plus de prix et
   l'approximation est plus grossière.
2. **Pas encore d'histogramme horizontal.** Cette version renvoie des valeurs par bougie (lignes).
   La documentation officielle permet des rectangles (`boxes`, coordonnées en indices de bougies,
   jusqu'à 2 000 visibles) : un histogramme horizontal par séance est donc **réalisable** et figure
   dans les améliorations (section 10). En attendant, la forme du profil se lit avec le **Volume
   Profile intégré** ; cet indicateur apporte les niveaux, l'historique et l'analyse.
3. **Alertes.** La documentation officielle l'indique : un script **ne peut pas** déclencher
   d'alerte (les alertes de prix sont une fonction séparée du terminal). L'alerte est donc
   **affichée** (légende du panneau score : heure, libellé, score). Pour être prévenu, poser une
   alerte de prix Hyperprop manuelle sur les niveaux clés (POC nu, VAH, VAL).
4. **Lignes de texte.** La légende est obtenue avec des tracés sans valeur dont seul le titre compte ;
   l'affichage de ces titres est à vérifier (V1). Les tableaux (`tables`) documentés permettraient un
   vrai cadre d'information : c'est ce qu'utilise l'indicateur Extension & Exhaustion.
5. **Tick automatique.** D'abord le tick fourni par le graphique (`chart.tickSize`). S'il est inconnu :
   plus petit écart entre deux prix des 3 000 premières bougies, sûr avec un historique normal mais
   parfois trop grand avec très peu de bougies ; renseignez alors `tickSize`.
6. **Score non optimisé.** Poids et seuils sont des choix de départ raisonnés, pas le résultat d'une
   optimisation. Jugez-les avec les statistiques, sur plusieurs semaines, NQ et GC séparément.
7. **Charge et historique.** Budget Hyperprop : 5 000 ms pour un calcul complet ; s'il est dépassé,
   Hyperprop recalcule seul sur les 2 000 dernières bougies. Hors plateforme : 100 000 bougies 1 min en
   ≈ 0,3 s (niveaux) et 0,15 s (score). L'historique 1 min fourni est d'environ **14 jours** : les POC nus
   plus anciens ne peuvent pas être connus. `maxBars` reste disponible en secours.
8. **Order flow.** Delta, déséquilibres bid/ask et absorption ne sont pas calculables à partir de
   bougies : ils ne sont pas simulés.

## 8. Absence de repaint

- Les niveaux d'une bougie ne dépendent que de cette bougie et des précédentes ; les niveaux
  « précédents » ne viennent que de séances terminées.
- Un événement est validé à la **clôture** de sa bougie de confirmation ; celui de la bougie en cours
  n'est pas affiché (sauf `showProvisional`).
- Vérifié par les tests : calcul sur données tronquées = calcul complet, bit pour bit ; modifier la
  bougie en cours ne change aucune bougie close ; taux de réussite sur marche aléatoire égal au hasard.
- Les **statistiques** utilisent, par définition, les bougies qui suivent chaque événement. Elles
  servent à l'évaluation et ne modifient jamais un événement.

## 9. Validation sur votre terminal

**V1 — Chargement.** `ILIAN VP — Niveaux` sur MNQ 1 min : pas d'erreur, lignes sur le graphique des
prix, légende lisible (POC nus, dernier événement). `ILIAN VP — Score` dans son panneau : barres
vertes/rouges, guides ±70, deux lignes de texte.

**V2 — Niveaux contre le Volume Profile intégré.** Même séance, même hauteur de ligne si le réglage
existe. Relever POC, VAH, VAL de la séance précédente dans les deux indicateurs, MNQ puis MGC.
Attendu : POC à quelques lignes près (limite 7.1) ; un écart constant fort indique une autre définition
de séance ou de zone de valeur : notez les réglages du Volume Profile intégré et envoyez-les-moi.

**V3 — POC nus.** Remonter 5 à 10 séances : chaque ligne « POC nu » commence après la séance qui suit
sa séance d'origine et s'arrête exactement sur la première bougie qui la touche.

**V4 — Pas de repaint.** Noter 3 événements du panneau score (heure, sens, score). Une heure plus
tard, recharger la page : ils sont identiques et à la même bougie. En temps réel, une barre de score
n'apparaît qu'à la clôture de sa bougie et ne change plus ensuite.

**V5 — Statistiques.** Noter la ligne « Stats » sur MNQ 1 min et MGC 1 min avec le plus long
historique disponible. Envoyez-la-moi : c'est la base pour décider s'il faut changer des poids.

**V6 — Charge.** Plus long historique en 1 min : pas de message rouge de dépassement de temps.

## 10. Améliorations possibles ensuite

- Profils composites (plusieurs séances) pour des HVN / LVN plus stables.
- Profil en temps passé (TPO) : single prints, excès, poor highs / lows.
- Histogramme horizontal du profil avec des `boxes`, marqueurs des réactions (`markers`) et tableau
  d'information (`tables`) : tous trois documentés par Hyperprop.
- Intégration du score Volume Profile dans le score global d'ILIAN VWAP MR PRO (module « niveaux »).

## Fichiers

| Fichier | Rôle |
|---|---|
| [`ilian_volume_profile_pro.js`](ilian_volume_profile_pro.js) | Le script à coller dans Hyperprop (deux fois : niveaux et score) |
| [`tests/test_volume_profile.js`](tests/test_volume_profile.js) | 39 tests hors plateforme : `node tests/test_volume_profile.js` (Node 18+) |
