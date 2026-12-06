# ILIAN VWAP Mean Reversion PRO — version Hyperprop Script

Version de l'indicateur qui s'exécute **directement sur les graphiques du terminal Hyperprop**
(langage : JavaScript « Hyperprop Scripts »). C'est l'option B choisie après le constat qu'un
indicateur NinjaScript ne peut pas être compilé dans Hyperprop.

> **Statut : étape 1 / 8 (VWAP Engine) — testée hors plateforme, PAS ENCORE exécutée sur Hyperprop.**
> Je n'ai pas accès à votre terminal. Le code a été écrit à partir du seul exemple officiel
> disponible (le code source du RSI intégré, que vous m'avez transmis) et vérifié par 27 tests
> automatiques contre un calcul de référence indépendant. Tant que la procédure de la section 6
> n'est pas faite sur votre terminal, l'étape 1 n'est **pas validée**.
>
> Aucun ordre n'est passé, aucune API externe, aucune licence. L'indicateur lit les bougies du
> graphique et trace des lignes, comme le RSI intégré.

## 1. Fichiers

| Fichier | Rôle |
|---|---|
| [`ilian_vwap_mr_pro.js`](ilian_vwap_mr_pro.js) | **Le script à coller dans Hyperprop** (étape 1 : VWAP, σ, bandes ±1/±2/±3, sessions) |
| [`outils/diagnostic_api_hyperprop.js`](outils/diagnostic_api_hyperprop.js) | Script à usage unique : lit la vraie structure des données sur votre terminal, puis s'arrête |
| [`tests/test_vwap_hyperprop.js`](tests/test_vwap_hyperprop.js) | Tests hors plateforme (Node 18+, aucune dépendance) : `node tests/test_vwap_hyperprop.js` |

## 2. Ce qui est confirmé et ce qui ne l'est pas

| Point | État | Source |
|---|---|---|
| Point d'entrée `function compute(bars, inputs, hp)` | **Confirmé** | Code du RSI intégré |
| Clôture d'une bougie : `b.c` | **Confirmé** | Code du RSI intégré |
| Retour `{ plots: [{ title, values, color, width }] }`, `null` = pas de point | **Confirmé** | Code du RSI intégré |
| Réglages lus par `inputs.<nom>`, déclarés dans l'onglet **Inputs** du builder (le code du RSI n'en déclare aucun) | **Confirmé** (lecture) / déclaration à vérifier | RSI + écran du builder (onglets Overview, Inputs, Style, Visibility) |
| Types de réglages : `input.int`, `input.source`, `input.bool`, `input.color`, `input.string`, `input.select` (pas de nombre décimal) | **Confirmé** | [Aide Hyperprop Scripts](https://www.hyperprop.com/help/write-your-own-indicator-with-hyperprop-scripts/) |
| Limite d'une seconde de calcul par exécution | **Confirmé** | Même page |
| Champs `o`, `h`, `l`, `v`, `t` (ouverture, plus haut, plus bas, volume, heure) | **À confirmer** | Hypothèse (même convention abrégée que `c`) |
| Unité de `t` (secondes ou millisecondes) | Géré automatiquement | Le script détecte les deux |
| `t` = heure d'**ouverture** de la bougie | **À confirmer** | Convention des graphiques web ; réglage `TIME_IS_BAR_OPEN` |
| Tracé sur le graphique des prix (« On price ») | **À confirmer** | La VWAP intégrée est « On price », le RSI « Own pane » ; le choix se fait dans le builder |

Si un champ n'existe pas sous le nom supposé, le script **s'arrête avec un message explicite**
(il ne trace jamais de valeurs fausses). Le diagnostic de la section 3 lève ces doutes en une fois.

## 3. Avant tout : le diagnostic (5 minutes, une seule fois)

1. **Indicators → New indicator**. Remplacer tout le code du modèle par le contenu de
   `outils/diagnostic_api_hyperprop.js`.
2. L'ajouter au graphique **MNQ 1 min**.
3. Le script s'arrête volontairement et affiche une erreur qui commence par `ILIAN_DIAG {...}`.
   **Copiez ce message en entier et envoyez-le-moi.** Il contient uniquement : les noms des champs
   des bougies et la première/dernière bougie (prix, volume, heure), la liste des fonctions `hp`,
   les réglages reçus, et un test de fuseau horaire. Aucune donnée de compte.
4. Si aucun message n'apparaît : remplacer `var MODE = 'erreur';` par `var MODE = 'legende';`,
   le résultat s'affiche (découpé) dans la légende de l'indicateur. Envoyez-moi une capture.
5. Supprimer ensuite cet indicateur.

Envoyez-moi aussi, si possible, **le modèle de code proposé par « New indicator »** (avant de
le remplacer) et ce que montre l'onglet **Overview** du builder (choix du panneau, notamment).

## 4. Installation de l'indicateur

1. **Indicators → New indicator** (ou dupliquer un indicateur dans *My indicators*).
2. Coller **tout** le contenu de `ilian_vwap_mr_pro.js` à la place du modèle.
3. Dans **Overview**, choisir l'affichage **sur le graphique des prix** (« On price » / overlay),
   pas dans un panneau séparé.
4. Nommer l'indicateur `ILIAN VWAP MR PRO`, enregistrer, l'ajouter au graphique MNQ ou MGC.
5. Sans aucun réglage déclaré, le script fonctionne avec les valeurs par défaut (section 5).

Pour modifier un réglage, deux possibilités :
- **le déclarer dans l'onglet Inputs** avec **exactement** le nom de la colonne « Nom » ci-dessous
  (le panneau de réglages est alors généré par Hyperprop) ;
- ou modifier la valeur dans le bloc `DEFAULTS` en haut du script.

## 5. Réglages

| Nom (exact) | Type à déclarer | Défaut | Rôle |
|---|---|---|---|
| `session` | select : `globex`, `rth`, `custom` | `globex` | `globex` : 18:00 → 17:00 heure de New York (session CME, NQ et GC). `rth` : 09:30 → 16:00. `custom` : fenêtre libre ci-dessous |
| `customStart` | string `HH:MM` | `08:20` | Début de la fenêtre libre, **heure de New York** (ex. GC COMEX 08:20) |
| `customEnd` | string `HH:MM` | `13:30` | Fin de la fenêtre libre (exclue). Peut passer minuit |
| `priceSource` | select : `hlc3`, `ohlc4`, `hl2`, `close` | `hlc3` | Prix représentatif de chaque bougie |
| `bandMultiplier1` / `2` / `3` | string (ou int) | `1` / `2` / `3` | Multiplicateurs des bandes. Décimales acceptées en texte : `1.5` ou `1,5` |
| `showVwap` | bool | vrai | Afficher la VWAP |
| `showUpper1`, `showLower1`, `showUpper2`, `showLower2`, `showUpper3`, `showLower3` | bool | vrai | Afficher chaque bande séparément |
| `hideSessionConnector` | bool | vrai | Ne pas tracer la 1re bougie de chaque session : évite le trait vertical qui relierait la session précédente à la nouvelle. Le calcul n'est pas modifié |
| `hidePartialSession` | bool | vrai | Ne rien tracer pour une session commencée **avant** la première bougie chargée (sa VWAP serait fausse, faute de données) |
| `vwapColor`, `vwapWidth` | color, int | `#F59E0B`, 2 | Couleur / épaisseur de la VWAP |
| `upper1Color`, `lower1Color`, `band1Width` | color, color, int | `#F08080`, `#90EE90`, 1 | Bandes ±1 |
| `upper2Color`, `lower2Color`, `band2Width` | color, color, int | `#CD5C5C`, `#3CB371`, 1 | Bandes ±2 |
| `upper3Color`, `lower3Color`, `band3Width` | color, color, int | `#FF3B30`, `#32CD32`, 2 | Bandes ±3 |

Un réglage invalide (session inconnue, heure `25:00`, multiplicateur ≤ 0 ou non numérique)
**arrête le script avec un message qui commence par `ILIAN VWAP :`** au lieu de tracer n'importe quoi.

`priceSource` : déclarez-le en **select** avec les 4 valeurs ci-dessus. Le type `input.source`
n'est pas encore documenté (il pourrait transmettre une série de prix au lieu d'un nom).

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
Order Flow s'affichera *MODULE UNAVAILABLE* et comptera 0 point (cahier des charges, section 6).

## 7. Absence de repaint

- La valeur d'une bougie ne dépend **que** des bougies précédentes de la session et d'elle-même.
- Bougie close : sa valeur ne change plus jamais. Bougie en cours : elle bouge jusqu'à sa clôture
  (comme la VWAP intégrée) ; les étapes suivantes (signaux) ne valideront qu'à la clôture.
- Vérifié par les tests : calcul sur données tronquées à *k* bougies = calcul complet à *k*,
  bit pour bit ; modifier la bougie en cours ne change aucune bougie close ; ajouter des bougies
  ne change pas l'historique.
- Seule exception, documentée : si l'horodatage s'avère être la **clôture** des bougies
  (`TIME_IS_BAR_OPEN = false`), la durée d'une bougie est estimée pour savoir si la **première**
  session chargée est incomplète. Avec une seule bougie chargée, cette estimation est impossible.
  Cela n'affecte que le masquage de cette première session, jamais les valeurs.

## 8. Validation sur votre terminal (bloquant pour passer à l'étape 2)

**V1 — Chargement.** Après le diagnostic (section 3) et les éventuelles corrections que je vous
enverrai : le script s'ajoute au graphique MNQ 1 min sans message d'erreur, 7 lignes visibles,
**sur le graphique des prix**.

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

**V5 — Charge.** Passer en 1 min avec le plus long historique disponible : pas d'erreur
« budget d'une seconde dépassé ». (Hors plateforme : 100 000 bougies en ≈ 0,1 s.)

## 9. Suite du projet

Les étapes 2 à 8 (Extension Detector, Reversal Detector, Trend Filter, Scoring /100, signaux,
dashboard, alertes, presets NQ/GC, statistiques) seront ajoutées **dans ce même script**, une
étape à la fois, après validation de la précédente. Les éléments qui dépendent de fonctions non
encore confirmées (marqueurs BUY/SELL, panneau dashboard, alertes, zones colorées) seront
vérifiés avec vous avant d'être utilisés ; s'ils n'existent pas dans Hyperprop Scripts, je
proposerai l'équivalent le plus proche (par exemple un tracé du score) et le signalerai clairement.

La version NinjaTrader 8 reste disponible dans [`../../NinjaTrader8/IlianVwapMeanReversionPro/`](../../NinjaTrader8/IlianVwapMeanReversionPro/README.md)
pour un usage sur NinjaTrader avec son propre flux de données.
