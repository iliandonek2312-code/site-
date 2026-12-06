# Protocole de validation sur Hyperprop — ILIAN VWAP Mean Reversion PRO

Le script a été vérifié hors plateforme (section 0). Ce protocole vérifie ce que seul votre terminal
peut confirmer : enregistrement, affichage, données réelles, temps réel. Chaque étape dit **quoi
faire**, **ce qui est attendu** et **quoi m'envoyer** en cas d'écart. Comptez environ 1 h 30, dont
une séance de marché ouvert pour V6.

Ne m'envoyez jamais d'identifiant de compte, de solde ni de mot de passe : une capture du graphique
et le texte d'un message d'erreur suffisent.

## 0. Déjà vérifié hors plateforme

`node tests/test_vwap_mr_pro.js` → 27 groupes de tests réussis : réglages valides et clés uniques ;
aucune API interdite par le bac à sable ; VWAP, σ, bandes, ATR, EMA, ADX contre des calculs de
référence ; sessions été / hiver, RTH, fenêtre libre ; écart en σ et zones ; scénario SELL construit
à la main (configuration, confirmation, niveaux, issue) et son miroir BUY exact ; affichage bougie par
bougie (SETUP 0/3 ?, SETUP 1/3, signal provisoire, signal confirmé) ; invalidation, expiration ;
quatre modes de confirmation ; filtre de tendance ; score ; TARGET 1 ; évaluation des sorties ; pas
de repaint ; pas d'anticipation ; sorties NQ / GC 1 et 5 min sous les plafonds Hyperprop ;
performances. `node tests/test_vwap_bandes.js` → 28 tests de l'outil léger.

## V1 — Enregistrement et affichage (NQ 1 min)

1. Installer l'indicateur (README, section 3) sur **MNQ ou NQ, 1 min**.
2. Attendu :
   - aucun message rouge ;
   - VWAP grise, bandes ±1 (pointillés), ±2, ±3 rouges au-dessus et vertes au-dessous, zones
     translucides entre ±2σ et ±3σ sur les 400 dernières bougies ;
   - tableau de bord en haut à droite : `Market` = votre symbole · `1m` · `Globex` et la tranche
     horaire, sans « not validated » ; ligne `Delta` = `N/A · no bid/ask in Hyperprop` ;
   - tableau `STATS` en bas à gauche, avec une ligne de dates ;
   - étiquettes `BUY nn` / `SELL nn` sur l'historique et, au besoin, un repère `SETUP n/3`.
3. Ouvrir les réglages : 130 réglages groupés (« Général · », « VWAP · », « Bandes ±2 · »…).
   Changer *Bandes ±2 · Style* en *Tirets* : seules les deux bandes ±2 changent.
4. **À m'envoyer en cas d'écart** : le message rouge exact, ou une capture.

## V2 — VWAP contre la VWAP intégrée

1. Ajouter la VWAP intégrée d'Hyperprop (période *Session*, bandes 1 / 2 / 3).
2. Relever VWAP et bande +2σ des deux indicateurs à **19:00**, **03:00** et **10:30 heure de New York**.
3. Attendu : écart nul ou de l'ordre du tick si les deux utilisent la même session et le même prix
   (hlc3). Un écart qui disparaît juste après 18:00 et grandit ensuite = définition de σ ou de prix
   différente ; un écart constant = session différente (noter l'heure de redémarrage de la VWAP intégrée).
4. **À m'envoyer** : les 6 relevés.

## V3 — NQ 5 min, GC 1 min, GC 5 min

Pour chacun : `Market` sans « not validated » ; sur l'or, niveaux ENTRY / STOP / T1 / T2 arrondis au
**tick de 0,1** et distances en ticks cohérentes (1 point d'or = 10 ticks) ; marge du stop de 3 ticks
(contre 4 sur NQ). Le tableau complet (« Tableau · Contenu = Complet ») affiche le détail du score.

## V4 — Volets séparés

1. Ajouter le script en *Separate pane* avec *Général · Affichage = écart à la VWAP en σ*.
   Attendu : histogramme rouge au-dessus de 0, vert au-dessous, zones colorées au-delà de ±2, lignes
   guides 0 / ±1 / ±2 / ±3, triangles BUY / SELL **à la même bougie** que les étiquettes du graphique.
2. Même chose avec *scores de conviction* : deux courbes 0–100, lignes 40 / 60 / 75 / 90 ; les
   scores restent à 0 tant que le prix est à moins de 1σ de la VWAP.

## V5 — Signaux confirmés figés (pas de repaint)

La documentation Hyperprop ne décrit pas de mode de relecture (« replay ») des séances passées : cette
étape n'en suppose pas. Elle vérifie que l'historique ne change pas quand le temps passe.

1. NQ 1 min. Noter l'heure (New York), le sens et le score de **5 signaux confirmés** (étiquettes
   pleines, sans `?`) et les prix ENTRY / STOP / T1 / T2 du dernier.
2. Une heure plus tard (ou le lendemain), recharger la page. Attendu : les 5 signaux sont à la même
   bougie, avec le même score ; de nouveaux signaux peuvent s'ajouter **après**.
3. Faire défiler le graphique vers la gauche pour charger plus d'historique. Attendu : les signaux
   notés restent identiques. Exception documentée : un signal situé dans les **toutes premières
   heures** des données chargées peut changer (ATR, EMA et ADX dépendent du point de départ des
   données : documentation technique, section 10).
4. **À m'envoyer en cas d'écart** : captures avant / après de la bougie concernée.

## V6 — Temps réel : en formation, provisoire, confirmé (marché ouvert)

1. 30 minutes de marché ouvert, NQ 1 min, de préférence quand le prix dépasse ±2σ.
2. Attendu :
   - seule la dernière bougie bouge ;
   - une bougie qui rejette la bande affiche `SELL SETUP 0/3 ?` (ou `BUY`) pendant qu'elle se forme,
     puis, une fois close, `SELL SETUP 1/3` ; ligne *Setup* du tableau : `SELL FORMING 1/3` ;
   - si la bougie suivante casse le bas du rejet : étiquette pâle `SELL nn ?`, ligne *Setup*
     `SELL CONFIRMING ?`, ligne *Signal* `SELL ? · provisional (bar not closed)` ; ces repères peuvent
     disparaître si la bougie se retourne avant sa clôture : c'est normal ;
   - à la clôture : étiquette pleine `SELL nn`, ligne *Signal* `SELL nn · confirmed 1 bar(s) ago`,
     lignes ENTRY / STOP / T1 / T2 ; une alerte `SELL confirmed · score nn` dans le tableau ;
   - les alertes `±2σ touched` n'apparaissent qu'**une fois** par extension.
3. Relever les valeurs de 3 bougies closes, recharger la page : identiques.

## V7 — Alertes de prix du terminal (notification)

Les scripts Hyperprop ne peuvent pas envoyer d'alerte. Tester l'architecture de remplacement : sur un
signal, poser une alerte de prix du terminal au niveau **STOP** et une au niveau **T2 VWAP** affichés ;
vérifier qu'elles se déclenchent.

## V8 — Statistiques

1. NQ 1 min, historique maximal ; noter le tableau `STATS` (All, BUY, SELL, Net $) et la ligne de dates.
2. Régler *Stats · Commission aller-retour* et *Glissement* à vos coûts réels : seule la ligne
   *Net $* change.
3. Même chose sur GC 1 min, puis en 5 min (plus de jours d'historique), avec *Stats · Contenu =
   Complet* pour voir Asia / London / New York.
4. Interprétation : moins de 30 signaux = échantillon trop petit, ne rien conclure. Un résultat ne
   compte que s'il reste positif **net de frais**, sur NQ **et** GC, et dans plusieurs sessions.
5. **À m'envoyer** : les quatre tableaux. C'est la base pour décider de changer un réglage — jamais à
   partir d'une seule séance.

## V9 — Charge

Graphique 1 min, historique au maximum : aucun message de dépassement du budget de 5 000 ms, et pas
de mention « Calculated on the last 2000 bars for speed ».

## Grille de résultat

| Étape | NQ 1m | NQ 5m | GC 1m | GC 5m |
|---|---|---|---|---|
| V1 / V3 Enregistrement et affichage | | | | |
| V2 VWAP contre VWAP intégrée | | — | | — |
| V4 Volets séparés | | | | |
| V5 Signaux confirmés figés | | | | |
| V6 Temps réel | | | | |
| V8 Statistiques notées | | | | |
| V9 Charge | | — | | — |

Cocher OK ou noter l'écart. Tant que V1, V5 et V6 ne sont pas OK sur au moins NQ 1 min et GC 1 min,
l'indicateur n'est pas validé pour un usage réel.
