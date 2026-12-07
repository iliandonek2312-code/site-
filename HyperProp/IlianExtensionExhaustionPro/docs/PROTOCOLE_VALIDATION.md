# Protocole de validation sur Hyperprop — ILIAN EXTENSION & EXHAUSTION PRO

Le script a été vérifié hors plateforme (tests automatiques, section 0). Ce protocole vérifie ce que
seul votre terminal peut confirmer : enregistrement, affichage, données réelles, temps réel. Chaque
étape dit **quoi faire**, **ce qui est attendu** et **quoi m'envoyer** en cas d'écart. Comptez environ
1 h 30, réparties sur une séance de marché ouvert pour V6 et V7.

Ne m'envoyez jamais d'identifiant de compte, de solde ni de mot de passe : une capture du graphique
et le texte d'un message d'erreur suffisent.

## 0. Déjà vérifié hors plateforme

`node tests/test_extension_exhaustion.js` → 23 groupes de tests réussis : déclarations de réglages
valides et clés uniques ; aucune API interdite par le bac à sable ; VWAP / σ / ATR / RSI / EMA / ADX
contre des calculs de référence ; sessions été / hiver ; scénario SELL construit à la main et son
miroir BUY exact ; invalidation ; filtre de tendance ; score ; pas de repaint ; pas d'anticipation ;
sorties NQ / GC 1 et 5 min sous les plafonds Hyperprop ; performances.

## V1 — Enregistrement et affichage (NQ 1 min)

1. Installer l'indicateur principal (README, section 2) sur **MNQ ou NQ, 1 min**.
2. Attendu :
   - aucun message rouge ;
   - VWAP grise, 6 bandes (rouges au-dessus, vertes au-dessous), zones translucides entre les bandes ;
   - tableau de bord en haut à droite, ligne `Instrument` = votre symbole · `preset NQ (auto)` (ou
     `MNQ (auto)`), ligne `Timeframe` = `1m` sans mention « not validated » ;
   - tableau des statistiques en bas à gauche, ligne `Costs` se terminant par `(chart)` (valeur du
     point fournie par Hyperprop) ou `(preset)` ;
   - repères ▼ BEAR REJECTION / ▲ BULL REJECTION et, s'il y en a, étiquettes BEAR / BULL EXHAUSTION.
3. Ouvrir les réglages : 142 réglages groupés (« Général · », « VWAP · », « Extension · »…).
   Changer *Bande haute 2 · Couleur* : seule cette ligne change.
4. **À m'envoyer en cas d'écart** : le message rouge exact, ou une capture.

## V2 — VWAP contre la VWAP intégrée

1. Ajouter la VWAP intégrée d'Hyperprop (période *Session*, bandes 1 / 2 / 3).
2. Relever VWAP et bande +2σ des deux indicateurs à **19:00**, **03:00** et **10:30 heure de New York**.
3. Attendu : écart nul ou de l'ordre du tick si les deux utilisent la même session et le même prix
   (hlc3). Un écart qui disparaît juste après 18:00 et grandit ensuite = définition de σ ou de prix
   différente ; un écart constant = session différente (noter l'heure de redémarrage de la VWAP intégrée).
4. **À m'envoyer** : les 6 relevés.

## V3 — NQ 5 min, GC 1 min, GC 5 min

Pour chacun : tableau `Timeframe` = `5m` ou `1m` sans « not validated » ; `Instrument` = `GC (auto)`
ou `MGC (auto)` pour l'or ; niveaux arrondis au **tick de l'or (0,1)** ; distances `t` cohérentes
(1 point d'or = 10 ticks). Pour le 5 min, appliquer si vous le souhaitez les suggestions du README
(section 5).

## V4 — Volet des scores

1. Installer le second script (*Separate pane*, *Général · Affichage = Volet séparé*).
2. Attendu : deux courbes 0–100 (verte BULL, rouge BEAR), lignes guides 40 / 60 / 75 / 90, triangles
   BUY / SELL aux signaux, petit tableau en haut à gauche avec `Order Flow MODULE UNAVAILABLE`.
3. Les scores restent à 0 hors extension ; chaque signal du graphique a son triangle à la même bougie.

## V5 — Signaux confirmés figés (pas de repaint)

La documentation Hyperprop ne décrit pas de mode de relecture (« replay ») des séances passées : cette
étape n'en suppose pas. Elle vérifie que l'historique ne change pas quand le temps passe.

1. NQ 1 min, marché ouvert ou fermé. Noter heure (New York), sens et score de **5 signaux confirmés**
   (étiquettes pleines) et les prix ENTRY / STOP du dernier.
2. Une heure plus tard (ou le lendemain), recharger la page. Attendu : les 5 signaux sont à la même
   bougie, avec le même score et les mêmes niveaux ; de nouveaux signaux peuvent s'ajouter **après**.
3. Faire défiler le graphique vers la gauche pour charger plus d'historique (Hyperprop relance alors le
   script). Attendu : les signaux notés restent identiques. Exception documentée : un signal situé
   dans les **toutes premières heures** des données chargées peut changer, car les moyennes
   récursives (ATR, EMA, RSI, ADX) dépendent du point de départ des données (documentation technique,
   section 14). Ce n'est pas une anticipation : l'effet disparaît après quelques centaines de bougies.
4. **À m'envoyer en cas d'écart** : captures avant / après de la bougie concernée.

## V6 — Temps réel : confirmé contre provisoire (marché ouvert)

1. 30 minutes de marché ouvert, NQ 1 min, de préférence pendant une extension (prix au-delà de ±2σ).
2. Attendu :
   - seule la dernière bougie bouge ; un signal provisoire (étiquette pâle `? (provisional)`) peut
     apparaître puis disparaître dans la bougie en cours : c'est normal ;
   - la bougie de rejet affiche `BEAR REJECTION` et *Reversal Status* indique `FORMING (1/3)` ;
   - la ligne *Signal* du tableau affiche `SELL ? · provisional (bar not closed)` pendant la bougie,
     puis `SELL · confirmed 1 bar(s) ago` ;
   - les alertes du tableau n'apparaissent qu'**une fois** par extension (pas de répétition à chaque tick).
3. Relever les valeurs de 3 bougies closes, recharger la page : identiques.

## V7 — Alertes de prix du terminal (notification)

Les scripts Hyperprop ne peuvent pas envoyer d'alerte. Tester l'architecture de remplacement : sur un
signal, poser une alerte de prix du terminal au niveau **STOP** et une au niveau **TP2 VWAP** affichés
par l'indicateur ; vérifier qu'elles se déclenchent.

## V8 — Statistiques

1. NQ 1 min, historique maximal ; noter le tableau *SIGNAL STATISTICS* (lignes All, BUY, SELL, Asia,
   London, New York, Net $) et la ligne *Data* (plage de dates).
2. Régler *Stats · Commission aller-retour* et *Glissement* à vos coûts réels : seule la ligne
   *Net $ (costs)* change.
3. Même chose sur GC 1 min, puis en 5 min (plus de jours d'historique).
4. Interprétation : moins de 30 signaux = échantillon trop petit, ne rien conclure. Un résultat ne
   compte que s'il reste positif **net de frais**, sur NQ **et** GC, et dans plusieurs sessions.
5. **À m'envoyer** : les quatre tableaux. C'est la base pour décider de changer un réglage — jamais
   à partir d'une seule séance.

## V9 — Charge

Graphique 1 min, remonter l'historique au maximum : aucun message de dépassement du budget de
5 000 ms, et pas de mention « Calculated on the last 2000 bars for speed ».

## Grille de résultat

| Étape | NQ 1m | NQ 5m | GC 1m | GC 5m |
|---|---|---|---|---|
| V1 / V3 Enregistrement et affichage | | | | |
| V2 VWAP contre VWAP intégrée | | — | | — |
| V4 Volet des scores | | | | |
| V5 Signaux confirmés figés | | | | |
| V6 Temps réel | | | | |
| V8 Statistiques notées | | | | |
| V9 Charge | | — | | — |

Cocher OK ou noter l'écart. Tant que V1, V5 et V6 ne sont pas OK sur au moins NQ 1 min et GC 1 min,
l'indicateur n'est pas validé pour un usage réel.
