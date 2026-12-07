# Protocole de validation sur Hyperprop — ILIAN MARKET MAP PRO

Le script a été vérifié hors plateforme (section 0). Ce protocole vérifie ce que seul votre terminal
peut confirmer : enregistrement, affichage, données réelles, temps réel. Chaque étape dit **quoi
faire**, **ce qui est attendu** et **quoi m'envoyer** en cas d'écart. Comptez environ 1 heure, dont
une partie pendant la séance de marché ouvert (V5).

Ne m'envoyez jamais d'identifiant de compte, de solde, de clé d'API ni de mot de passe : une capture
du graphique et le texte d'un message d'erreur suffisent.

## 0. Déjà vérifié hors plateforme

`node tests/test_market_map_pro.js` → 26 groupes de tests réussis : réglages valides et clés uniques ;
aucune API interdite par le bac à sable ; séance RTH contre l'heure de New York calculée par `Intl`
(été et hiver) ; VWAP contre un recalcul bougie par bougie (RTH, Globex, fenêtre libre) ; profil
contre une référence indépendante (volume conservé, POC, Value Area par la méthode des paires, cas
construits à la main dans les deux sens et à égalité) ; hauteur de ligne et plafond de 200 lignes ;
largeurs et couleurs des boîtes ; zones construites à la main (pivot connu à p + 4, ratio de volume,
bords pondérés par le volume, boîte dessinée à k + 0,5) ; refus des pivots non stricts et des volumes
faibles ; cassure par clôture ou mèche, expiration, remplacement, zones voisines ; symétrie exacte
Supply / Demand sur 3 jeux de données ; pas de repaint (coupes de l'historique) ; la bougie en cours
ne crée ni ne casse rien ; mode horloge ; formats de date, volume absent, ticks ; sorties NQ / GC en
1 et 5 min sous les plafonds Hyperprop ; performances. Des altérations volontaires du script (pivot,
filtre de volume, cassure, bougie en cours, paires de la Value Area, pondération…) sont toutes
détectées par la suite.

## V1 — Enregistrement et affichage (NQ 5 min, séance RTH)

1. Installer l'indicateur (README, section 3) sur **NQ ou MNQ, 5 min**, avec au moins 2 jours d'historique.
2. Attendu :
   - aucun message rouge ;
   - sur la dernière séance RTH (09:30 → 16:00 New York) : barres de volume horizontales à gauche à
     partir de la première bougie de 09:30, Value Area en rose, une ligne plus vive pour le POC ;
   - ligne du POC en **tirets blancs** avec l'étiquette `POC 21,602.75` (format : virgule des
     milliers, 2 décimales) ;
   - VWAP rose avec l'étiquette `VWAP 21,553.75` pendant la séance (plus d'étiquette VWAP après 16:00) ;
   - au plus 2 boîtes `Supply` (rose) et 2 boîtes `Demand` (grise), avec un volume relatif ≥ `1.2×`.
3. Ouvrir les réglages : 51 réglages groupés (« Session · », « VWAP · », « Profil · », « POC · »,
   « Value Area · », « Zones · », « Affichage · »). Cocher *Value Area · Afficher VAH et VAL* : deux
   lignes pointillées et deux étiquettes apparaissent aux bords de la zone rose.
4. **À m'envoyer en cas d'écart** : une capture, ou le message rouge exact.

## V2 — VWAP contre la VWAP intégrée

1. Ajouter la VWAP intégrée d'Hyperprop (période *Session*) et noter l'heure à laquelle elle
   redémarre (09:30 ou 18:00 heure de New York). Régler *Session · Type* de Market Map sur la même
   séance (RTH ou Globex).
2. Relever la VWAP des deux indicateurs à **10:00**, **12:00** et **15:30 heure de New York**.
3. Attendu : écart nul ou de l'ordre du tick si les deux utilisent le même prix (hlc3). Un écart
   constant = session différente ; un écart qui grandit au fil de la séance = prix représentatif
   différent (essayer *VWAP · Prix retenu par bougie*).
4. **À m'envoyer** : les 6 relevés.

## V3 — Profil et POC contre le volume réel

1. Relever sur NQ 5 min le POC et la Value Area (VAH / VAL) d'une séance **terminée** affichée par
   Market Map.
2. Les comparer à ce qu'affiche un profil de volume du terminal sur la même séance, avec une hauteur
   de ligne comparable (Market Map : 20 ticks = 5 points en 5 min ; réglage *Profil · Hauteur d'une
   ligne*).
3. Attendu : même zone de prix pour le POC (écart d'une ligne possible : la répartition du volume
   d'une bougie sur ses lignes est une convention, uniforme ici) et Value Area proche. Si l'écart est
   plus grand : essayer *Profil · Répartition du volume = prix typique*.
4. **À m'envoyer** : les deux profils en capture.

## V4 — NQ 1 min, GC 1 min et 5 min

Pour chacun : aucune erreur ; sur l'or, prix avec **1 décimale** (tick de 0,1) et profil en lignes de
0,5 point (1 min) ou 1 point (5 min) ; sur NQ 1 min, lignes de 2,5 points. Les zones restent lisibles
(pas de mur de boîtes) : sinon augmenter *Zones · Volume relatif minimum du pivot* (1,5×).

## V5 — Temps réel (marché ouvert)

1. 30 minutes de marché ouvert, NQ 5 min.
2. Attendu :
   - seuls la VWAP, le POC, la Value Area et la dernière barre du profil bougent (en développement) ;
   - une zone **n'apparaît jamais rétroactivement** : elle n'est dessinée qu'une fois la 4e bougie
     après son pivot close (au début de la 5e), jamais à gauche de ce point, et ne se déplace plus ;
   - une zone existante ne disparaît que par une **clôture** au-delà de son bord extérieur (ou après
     300 bougies, ou remplacée par une zone voisine plus fournie) : une mèche seule ne l'efface pas ;
   - la bougie en cours n'ajoute ni ne supprime aucune zone.
3. Relever les zones affichées, recharger la page : identiques.

## V6 — Charge

Graphique 1 min, historique au maximum : aucun message de dépassement du budget de 5 000 ms.

## V7 — Combinaison avec VWAP Mean Reversion PRO

1. Sur le même graphique, ajouter `ILIAN VWAP MR PRO` avec *VWAP · Session = RTH*, *VWAP · Afficher la
   VWAP* décoché.
2. Attendu : une seule VWAP visible (celle de Market Map) ; les bandes ±1 / ±2 / ±3σ de MR PRO sont
   centrées dessus ; les signaux BUY / SELL restent affichés.

## Grille de résultat

| Étape | NQ 5m | NQ 1m | GC 5m | GC 1m |
|---|---|---|---|---|
| V1 Enregistrement et affichage | | | | |
| V2 VWAP contre VWAP intégrée | | — | — | — |
| V3 Profil et POC | | — | | — |
| V4 Lisibilité | | | | |
| V5 Temps réel | | — | — | — |
| V6 Charge | — | | — | |
| V7 Avec VWAP MR PRO | | — | — | — |

Cocher OK ou noter l'écart. Tant que V1, V2 et V5 ne sont pas OK sur NQ 5 min, l'indicateur n'est pas
validé pour un usage réel.
