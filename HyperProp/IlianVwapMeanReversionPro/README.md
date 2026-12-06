# ILIAN VWAP Mean Reversion PRO — version Hyperprop Script

Version de l'indicateur qui s'exécute **directement sur les graphiques du terminal Hyperprop**
(langage : JavaScript « Hyperprop Scripts »). C'est l'option B choisie après le constat qu'un
indicateur NinjaScript ne peut pas être compilé dans Hyperprop.

> **Statut : étape 1 / 8 (VWAP Engine) — conforme au contrat officiel Hyperprop Script, testée
> hors plateforme, PAS ENCORE exécutée sur votre terminal.** Le code suit la documentation
> officielle [docs.hyperprop.com/indicators](https://docs.hyperprop.com/indicators) et est vérifié
> par 28 tests automatiques contre un calcul de référence indépendant. Je n'ai pas accès à votre
> terminal : tant que la procédure de la section 8 n'est pas faite, l'étape 1 n'est **pas validée**.
>
> Aucun ordre n'est passé, aucune API externe, aucune licence. L'indicateur lit les bougies du
> graphique et trace des lignes.
>
> Les étapes 2 à 8 du cahier des charges (extension, rejet, score, signaux, tableau de bord,
> statistiques) sont livrées dans l'indicateur **ILIAN Extension & Exhaustion PRO** :
> [`../IlianExtensionExhaustionPro/`](../IlianExtensionExhaustionPro/README.md).

## 1. Fichiers

| Fichier | Rôle |
|---|---|
| [`ilian_vwap_mr_pro.js`](ilian_vwap_mr_pro.js) | **Le script à coller dans Hyperprop** (VWAP, σ, bandes ±1/±2/±3, sessions) |
| [`tests/test_vwap_hyperprop.js`](tests/test_vwap_hyperprop.js) | Tests hors plateforme (Node 18+, aucune dépendance) : `node tests/test_vwap_hyperprop.js` |

Le script de diagnostic des versions précédentes a été retiré : la documentation officielle
répond désormais à toutes ses questions (champs des bougies, réglages, limites).

## 2. Contrat Hyperprop utilisé (documentation officielle)

| Point | Ce que fait le script |
|---|---|
| Réglages | 27 déclarations `input.*` en tête de script : Hyperprop génère le panneau de réglages tout seul |
| Point d'entrée | `function compute(bars, inputs, hp, chart)` |
| Bougies | `{ time: Date, o, h, l, c, v? }`, de la plus ancienne à la plus récente ; `time` = ouverture de la bougie |
| Retour | `{ plots: [{ title, values, color, width }] }`, `null` = pas de point |
| Budget | 5 000 ms pour un calcul complet (100 000 bougies ≈ 0,1 s hors plateforme) |
| Volume absent | Le contrat le déclare facultatif (`v?`) : sans aucun volume, le script s'arrête avec un message clair (une VWAP sans volume n'a pas de sens) |

Un champ manquant ou un réglage invalide **arrête le script avec un message qui commence par
`ILIAN VWAP :`**, affiché en rouge par Hyperprop : il ne trace jamais de valeurs fausses.

## 3. Installation

1. **Indicators → My scripts → Create script**.
2. Coller **tout** le contenu de `ilian_vwap_mr_pro.js` à la place du modèle.
3. Choisir **Overlay** (sur le graphique des prix).
4. **Save & add to chart**, sur MNQ / NQ ou MGC / GC, en 1 min ou 5 min.

Les réglages se changent ensuite dans le panneau de l'indicateur, sans toucher au code.

## 4. Unité de temps

Le calcul est « Bar-Based » (section 6) : préférez le **1 min** pour la précision. Le 5 min
fonctionne, avec une VWAP un peu plus éloignée de la VWAP transaction par transaction.

## 5. Réglages

| Réglage (panneau Hyperprop) | Type | Défaut | Rôle |
|---|---|---|---|
| Session | select | CME Globex | Globex : 18:00 → 17:00 heure de New York (session CME, NQ et GC). RTH : 09:30 → 16:00. Fenêtre libre : heures ci-dessous |
| Début / Fin de la fenêtre libre (HH:MM New York) | string | `08:20` / `13:30` | Fenêtre libre, **heure de New York** (ex. GC COMEX 08:20 → 13:30). La fin est exclue ; la fenêtre peut passer minuit |
| Prix retenu par bougie | select | (H + B + C) / 3 | Prix représentatif de chaque bougie : hlc3, ohlc4, hl2 ou clôture |
| Bande 1 / 2 / 3 (multiple de sigma) | float | 1 / 2 / 3 | Multiplicateurs des bandes (0,1 à 10) |
| Afficher la VWAP, Afficher la bande haute / basse 1, 2, 3 | bool | oui | Masquage individuel des 7 lignes |
| Couper les lignes entre deux sessions | bool | oui | Ne pas tracer la 1re bougie de chaque session : évite le trait vertical qui relierait deux sessions. Le calcul n'est pas modifié |
| Masquer la session incomplète du début | bool | oui | Ne rien tracer pour une session commencée **avant** la première bougie chargée (sa VWAP serait fausse, faute de données) |
| Couleur / Épaisseur de la VWAP | color, int | `#F59E0B`, 2 | |
| Couleur des bandes haute / basse 1, Épaisseur des bandes 1 | color, int | `#F08080`, `#90EE90`, 1 | |
| … bandes 2 | color, int | `#CD5C5C`, `#3CB371`, 1 | |
| … bandes 3 | color, int | `#FF3B30`, `#32CD32`, 2 | |

Un réglage invalide (heure `25:00`, multiplicateur ≤ 0…) arrête le script avec un message
`ILIAN VWAP :` au lieu de tracer n'importe quoi.

## 6. Calculs

Pour chaque bougie *i* de la session, avec *p_i* le prix représentatif et *v_i* le volume :

- **VWAP** = Σ v_i·p_i / Σ v_i
- **σ** (écart-type pondéré par le volume, population) = √( Σ v_i·(p_i − VWAP)² / Σ v_i )
- **Bandes** = VWAP ± m_k·σ, pour m_1, m_2, m_3

σ est calculé par l'algorithme incrémental de West (1979), numériquement stable : la formule
naïve Σv·p²/Σv − VWAP² perd toute précision sur NQ (prix ≈ 20 000, σ de quelques points).
Une bougie de volume nul n'ajoute rien. Une session sans volume ne trace rien.

**Sessions** : l'heure de New York est calculée par la règle américaine des changements d'heure
(2e dimanche de mars → 1er dimanche de novembre, à 2 h locales), sans dépendre du fuseau de votre
ordinateur. Les tests la comparent heure par heure à la base officielle des fuseaux (IANA) de 2024
à 2030. La session CME redémarre donc toujours à **18:00 heure de New York**, été comme hiver :
**minuit à Paris**, sauf pendant les deux à trois semaines où les États-Unis ont déjà changé d'heure
et pas l'Europe (mi-mars → fin mars, fin octobre → début novembre) : **23:00 à Paris**.

### Limite à connaître : VWAP « Bar-Based »

Un script Hyperprop reçoit des **bougies**, pas les transactions. La VWAP est donc calculée avec
**un prix représentatif par bougie** : c'est une **approximation** de la VWAP transaction par
transaction, pas son équivalent. L'écart diminue avec la taille des bougies (1 min < 5 min).
Pour cette raison, conservez une unité de temps de **1 min** pour le calcul quand c'est possible.
Le mode Tick-Based et le module Order Flow (delta, déséquilibres bid/ask) **ne sont pas
réalisables** en Hyperprop Script avec ce qui est documenté : ils ne seront pas simulés. Le module
Order Flow est affiché *MODULE UNAVAILABLE* et compte 0 point dans l'indicateur Extension & Exhaustion.

## 7. Absence de repaint

- La valeur d'une bougie ne dépend **que** des bougies précédentes de la session et d'elle-même.
- Bougie close : sa valeur ne change plus jamais. Bougie en cours : elle bouge jusqu'à sa clôture
  (comme la VWAP intégrée) ; les étapes suivantes (signaux) ne valideront qu'à la clôture.
- Vérifié par les tests : calcul sur données tronquées à *k* bougies = calcul complet à *k*,
  bit pour bit ; modifier la bougie en cours ne change aucune bougie close ; ajouter des bougies
  ne change pas l'historique.
- `time` est l'heure d'**ouverture** de la bougie (documentation officielle). Le réglage interne
  `TIME_IS_BAR_OPEN` reste dans le code pour d'autres sources de données ; il ne faut pas le modifier
  sur Hyperprop.

## 8. Validation sur votre terminal (bloquant pour passer à l'étape 2)

**V1 — Chargement.** Le script s'enregistre et s'ajoute au graphique MNQ 1 min sans message
rouge, 7 lignes visibles **sur le graphique des prix**, et le panneau de réglages affiche les
27 réglages de la section 5. Si un message rouge apparaît, envoyez-le-moi tel quel.

**V2 — Comparaison avec la VWAP intégrée.** Ajouter la VWAP intégrée (*Period : Session*, cocher
*Std Dev Bands*, *Band 2*, *Band 3*, multiplicateurs 1 / 2 / 3). Relever dans la légende, pour les
deux indicateurs, VWAP et bandes ±1 / ±2 / ±3 à trois moments : **19:00**, **03:00** et
**10:30 heure de New York** (01:00, 09:00 et 16:30 à Paris, hors semaines de décalage), sur
MNQ 1 min puis MGC 1 min. Envoyez-moi les 2 × 3 relevés.
- Écart nul ou de l'ordre du tick : même définition de session et de prix représentatif.
- Écart qui **disparaît** juste après 18:00 et grandit ensuite : même session, prix représentatif
  ou méthode de σ différents (je l'alignerai sur la VWAP intégrée si vous le souhaitez).
- Écart constant ou VWAP intégrée qui redémarre à une autre heure : définitions de session
  différentes ; noter l'heure à laquelle la VWAP intégrée redémarre.

**V3 — Redémarrage de session.** Sur MNQ 1 min, faire défiler jusqu'à 18:00 heure de New York
(minuit à Paris) : une nouvelle VWAP démarre, collée au prix, avec des bandes très serrées qui
s'écartent ensuite ; la ligne reprend à la bougie de 18:01, sans trait vertical depuis la session
précédente. Avec `session = rth`, rien n'est tracé hors de 09:30 – 16:00.

**V4 — Temps réel.** Pendant 15 minutes de marché ouvert : seule la dernière bougie bouge ; noter
les valeurs de 3 bougies closes, recharger la page, vérifier qu'elles sont identiques.

**V5 — Charge.** Passer en 1 min avec le plus long historique disponible (≈ 14 jours) : pas
d'erreur de dépassement de temps. (Hors plateforme : 100 000 bougies en ≈ 0,1 s ; budget
Hyperprop : 5 000 ms.)

## 9. Suite du projet

Les modules d'analyse prévus aux étapes 2 à 8 (extension, rejet, momentum, RSI, tendance, score
/100, signaux, objectifs, tableau de bord, alertes, presets NQ / GC, statistiques) sont réunis dans
[**ILIAN Extension & Exhaustion PRO**](../IlianExtensionExhaustionPro/README.md), qui embarque sa
propre VWAP de session (même moteur que ce script). Ce script-ci reste l'outil léger « VWAP + bandes ».

La version NinjaTrader 8 reste disponible dans [`../../NinjaTrader8/IlianVwapMeanReversionPro/`](../../NinjaTrader8/IlianVwapMeanReversionPro/README.md)
pour un usage sur NinjaTrader avec son propre flux de données.
