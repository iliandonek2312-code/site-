# GOLD Smart Money / ICT — Structure • Liquidity • Confluence

Indicateur TradingView **Pine Script v5** spécialisé **OR**, conçu pour l'intraday sur
**XAU/USD (CFD)**, **GC / GC1! (Gold Futures)** et **MGC / MGC1! (Micro Gold Futures)**.

Fichier : [`GOLD_SMC_ICT.pine`](./GOLD_SMC_ICT.pine)

> **Autre projet du dépôt** : **ILIAN VWAP Mean Reversion PRO** (NQ / GC, scalping 1 et 5 min : VWAP de session, bandes ±1/±2/±3σ, surachat / survente relatifs à la VWAP, rejet sur bande, bougie de retournement, filtre de tendance, score /100, BUY / SELL avec TARGET 1 bande intermédiaire et TARGET 2 VWAP, configurations en formation distinctes des signaux confirmés, statistiques) :
> Hyperprop Script → [`HyperProp/IlianVwapMeanReversionPro/`](./HyperProp/IlianVwapMeanReversionPro/README.md) ;
> NinjaTrader 8 (VWAP seule, étape 1) → [`NinjaTrader8/IlianVwapMeanReversionPro/`](./NinjaTrader8/IlianVwapMeanReversionPro/README.md).
> Également pour Hyperprop : **ILIAN Volume Profile PRO** (POC, VAH, VAL, HVN, LVN, POC nus, réactions et score) → [`HyperProp/IlianVolumeProfilePro/`](./HyperProp/IlianVolumeProfilePro/README.md).
> Et **ILIAN Market Map PRO** (profil de volume de séance, POC, VWAP et zones Supply / Demand sur pivots pondérés par le volume, d'après une capture NQ 5 min) → [`HyperProp/IlianMarketMapPro/`](./HyperProp/IlianMarketMapPro/README.md).
> Et **ILIAN Extension & Exhaustion PRO** (VWAP de session, bandes σ, extension statistique, épuisement du prix, du momentum et de la volatilité, continuation ratée, scores haussier / baissier, signaux, tableau de bord, statistiques) → [`HyperProp/IlianExtensionExhaustionPro/`](./HyperProp/IlianExtensionExhaustionPro/README.md).

> **Avertissement.** Cet indicateur est un outil de **lecture de contexte et de filtrage**.
> Il ne prédit rien, n'annonce aucun taux de réussite et ne garantit aucune performance.
> Les niveaux Entry / SL / TP sont des **propositions géométriques** à valider par votre propre
> gestion du risque. Le trading comporte un risque de perte.

---

## 0. Note préalable sur la demande

La demande contenait la ligne `[COLLER ICI LE CODE PINE SCRIPT ACTUEL]` : **aucun code source
existant n'a été fourni**, et le dépôt était vide. Les points 1 et 2 de votre checklist de
validation (« analyse mon code actuel », « identifie ses erreurs logiques ») ne peuvent donc pas
porter sur votre script.

Ce qui est livré à la place :

- un indicateur complet écrit **from scratch** couvrant les points 1 à 20 de la demande ;
- à la section **1. Pièges évités** ci-dessous, la liste des **erreurs logiques et sources de
  repaint classiques** des indicateurs Smart Money / ICT, avec la façon dont ce code les traite.
  Servez-vous-en comme grille de diff contre votre version : chaque point est vérifiable ligne à ligne.

Si vous collez votre script existant, l'audit point par point pourra être fait dessus.

---

## 1. Pièges évités (audit des erreurs classiques SMC/ICT)

### 1.1 Erreurs logiques fréquentes

| Piège courant | Traitement dans ce code |
|---|---|
| Pivots recalculés « au fil de l'eau », swings qui bougent | `ta.pivothigh/pivotlow(len, len)` uniquement : un pivot n'existe que `len` bougies après son sommet. Retard assumé, structure définitive. |
| Micro-swings pris pour de la structure | Filtre d'amplitude `minSwingAtr × ATR` par rapport au pivot opposé (section 4). |
| BOS déclaré sur une simple mèche | Trois modes explicites : `Mèche` / `Clôture` (défaut) / `Clôture stricte` (clôture + marge ATR + corps directionnel). |
| Même niveau rebalayé → BOS émis en boucle | Drapeaux `swHighBrk` / `swLowBrk` : un niveau cassé ne peut plus générer d'événement. |
| CHoCH confondu avec BOS | `CHoCH` uniquement si `trend` était **établi en sens inverse** (`trend == -1` pour un CHoCH haussier). La toute première cassure est un BOS, pas un CHoCH. |
| Un OB créé sur chaque bougie opposée | Un OB n'est créé **que** lors d'une cassure de structure, avec impulsion minimale (`obMinImpulse × ATR`) **et** distance max OB→cassure (`obMaxDist`). |
| OB/FVG accumulés à l'infini → graphique illisible et script lent | Plafonds durs par côté (`maxOb`, `maxFvg`, défaut 3), le plus ancien est supprimé **et son objet `box` détruit**. |
| FVG microscopiques | Double seuil : `max(fvgAtrMin × ATR, fvgMinPts)` **et** exigence de corps d'impulsion (`fvgImpAtr × ATR`) sur la bougie centrale. Spécifique or : un gap de cotation n'est pas une impulsion. |
| « Sweep » = simple cassure | Un sweep exige : pénétration **≥ min** ET **≤ max** (au-delà c'est une vraie cassure, rejetée), mèche ≥ `swpWickRatio` du range, **et re-clôture du bon côté**. Distinction *faible* / *confirmé* (CHoCH/BOS dans les `swpConfBars` bougies suivantes). |
| Même pool balayé plusieurs fois | Le niveau est **retiré du tableau** dès qu'il est consommé (`array.remove`). |
| Signaux en rafale sur la même configuration | `sigCooldown` (pause minimale en bougies) + logique de transition. |
| Score brut illisible (« 7 points ») | Score **normalisé 0–100** : `100 × Σ(composante × poids) / Σ(poids)`. Changer les poids ne casse pas l'échelle. |
| Indicateur qui produit toujours un signal | Filtre **NO TRADE** prioritaire, avec **raison affichée** (section 12). |

### 1.2 Sources de repaint et leur traitement

| Source | Statut | Détail |
|---|---|---|
| Pivots | **Non-repaint** | `ta.pivothigh(len, len)`. Contrepartie : `len` bougies de retard. C'est structurel, pas contournable. |
| BOS / CHoCH | **Non-repaint** | Évalués contre des niveaux déjà confirmés, jamais contre un pivot en formation. |
| Order Blocks / FVG | **Non-repaint** | Créés à partir de bougies clôturées ; en mode strict, uniquement sur clôture. |
| Sweeps | **Non-repaint** | Nécessitent la clôture de la bougie du côté opposé au balayage. |
| Labels / boxes / signaux | **Non-repaint** si `Confirmer sur clôture` = ON (défaut) | Aucun objet créé sur la bougie en cours. |
| MTF (`request.security`) | **Non-repaint** si `bougies MTF clôturées` = ON (défaut) | `lookahead = barmerge.lookahead_off` **toujours** (jamais `lookahead_on`, qui lit le futur). Option ON = valeur de la bougie supérieure **précédente**, donc définitive. |
| MTF avec option OFF | **Peut évoluer en direct** | La bougie HTF en cours n'est pas close, sa valeur peut changer jusqu'à sa clôture. Ce n'est pas une réécriture de l'historique, mais l'affichage live peut varier. **Le dashboard l'indique explicitement** (`⚠ MTF non clôturé (peut évoluer)`). |
| Setup en cours de formation | **Signalé** | Marqué `(en attente)` dans le dashboard tant que la bougie n'est pas close. |

> **Vérification pratique du repaint** : comparez le graphique en temps réel et après rechargement
> (`Ctrl+R`). Avec les réglages par défaut, les signaux historiques doivent être identiques.
> Réglez vos alertes sur **« Once per bar close »**.

### 1.3 Faux signaux : ce qui les filtre

- Volatilité trop faible (`ATR / moyenne < loVolMult`) → marché mort, sorties coûteuses.
- Volatilité extrême (`> hiVolMult`) → news, stops balayés.
- Bougie excessivement grande (`range > maxBarAtr × ATR`) → entrée en retard, SL démesuré.
- Mouvement déjà trop étendu (`|close − EMA| > extAtrMult × ATR`) → chasse au prix.
- Marché sans direction (`ADX < adxMin`) sauf si un sweep **confirmé** vient de se produire.
- Conflit HTF / LTF.
- Configuration collée à une zone opposée (`oppositeNear`).
- Ni zone ni liquidité exploitable.
- Score sous le seuil.

---

## 2. Problèmes spécifiques à l'OR

| Sujet | Traitement |
|---|---|
| Amplitude très variable selon la séance | Tous les seuils de taille sont **en multiples d'ATR**, jamais en dollars codés en dur. Les seuils absolus optionnels (points/ticks) sont là en complément, pas en base. |
| Mèches longues et bruit d'exécution | Le mode de cassure par défaut est la **clôture**, pas la mèche. Le sweep exige une part de mèche minimale — c'est justement le comportement typique de l'or sur les prises de liquidité. |
| Explosions de volatilité (NFP, CPI, FOMC, fixings) | Filtre de volatilité extrême + filtre de bougie trop étendue. Aucun calendrier économique n'est accessible depuis Pine : **ces événements ne peuvent pas être détectés nominativement**, seulement par leur signature de volatilité. |
| Gaps du week-end / rollover | Le proxy de qualité d'exécution (moyenne de \|open − clôture précédente\|) monte lors des rollovers et des ouvertures illiquides. |
| Sessions asiatiques calmes / Londres-NY actives | Pondération par session, et blocage optionnel hors des sessions liquides. |

---

## 3. Différences CFD / Futures — ce qui change réellement

| | XAU/USD CFD | GC / MGC (CME) |
|---|---|---|
| `syminfo.type` | `cfd` (parfois `forex` selon le broker) | `futures` |
| `syminfo.mintick` | typiquement **0.01** | typiquement **0.1** |
| Volume | Volume **du broker** — souvent un compteur de ticks, non centralisé, non comparable d'un broker à l'autre | Volume **réel et centralisé** de l'exchange |
| Prix | Spot | Future : intègre une **base** (contango / backwardation) → **les niveaux ne sont pas transposables** d'un symbole à l'autre |
| Horaires | Dépendent du broker | Session CME quasi 23h, avec coupure quotidienne |
| Spread | Variable selon le broker, **inaccessible depuis Pine** | Marché centralisé, spread inaccessible aussi |
| Contrat | Sans taille standard | GC = 100 oz, MGC = 10 oz |

**Conséquences dans le code :**

1. `instMode` (`AUTO` / `CFD` / `FUTURES`) — `AUTO` lit `syminfo.type`. Forcez la valeur si votre
   flux XAUUSD est étiqueté `forex`.
2. Les filtres de volume sont **désactivés en mode CFD**, quel que soit le réglage : comparer un
   volume broker à une moyenne de volume broker n'a pas la même signification qu'un volume CME, et
   supposer l'équivalence serait une erreur d'interprétation.
3. Toutes les tolérances par défaut sont exprimées **en ATR**, donc automatiquement homogènes entre
   un symbole coté au 0.01 et un symbole coté au 0.1. Si vous passez la tolérance EQH/EQL en
   « Ticks », **rappelez-vous qu'un tick ne vaut pas la même chose sur les deux instruments**.
4. L'indicateur ne fait **jamais** de `request.security` vers un autre symbole : aucun mélange
   spot/future n'est possible.

---

## 4. Gestion des sessions et de l'heure d'été

Les sessions sont définies par **plage horaire + fuseau IANA**, et lues via
`time(timeframe.period, session, timezone)`.

- TradingView applique lui-même la règle DST du fuseau choisi : une session `0930-1600` en
  `America/New_York` reste correcte **toute l'année**.
- **Ne jamais coder ces sessions en décalage UTC fixe** : Londres et New York ne changent pas
  d'heure aux mêmes dates (typiquement ~2 à 3 semaines de décalage deux fois par an), et un overlap
  codé en UTC serait faux pendant ces périodes.
- L'overlap est un **input séparé** (`0800-1200` New York par défaut) plutôt qu'une intersection
  calculée : c'est plus lisible et cela vous laisse le contrôle exact de la fenêtre.
- Les extrêmes d'une session terminée sont automatiquement injectés comme **pools de liquidité**
  (option `Utiliser les highs/lows de session comme liquidité`).

Réglages par défaut : Asie `0900-1500` Asia/Tokyo · Londres `0800-1630` Europe/London ·
New York `0930-1600` America/New_York · Overlap `0800-1200` America/New_York.
Ajustez-les à votre broker et à votre style — le CME et un CFD n'ont pas les mêmes horaires de cotation.

---

## 5. Limites de TradingView / Pine Script — ce qui n'a PAS été implémenté

Ces fonctionnalités ont été demandées mais **ne peuvent pas être réalisées honnêtement** en Pine v5.
Elles sont documentées plutôt que simulées :

1. **Spread réel** — Pine n'expose ni bid, ni ask, ni spread dans un indicateur. Un « filtre de
   spread » serait une invention. Remplacé par un **proxy explicite** (moyenne de
   \|open − clôture précédente\|), désactivé par défaut et clairement étiqueté comme proxy.
2. **Volume centralisé sur CFD** — indisponible par nature. Les filtres de volume sont donc
   restreints au mode Futures.
3. **Carnet d'ordres / delta / footprint** — hors de portée de Pine Script.
4. **Calendrier économique** — inaccessible depuis Pine. Les news ne sont détectables que par leur
   signature de volatilité.
5. **Structure sans latence** — mathématiquement impossible sans repaint : confirmer un pivot exige
   d'attendre les bougies suivantes. Le paramètre de sensibilité vous laisse arbitrer.
6. **Limites de la plateforme** — 500 boxes / 500 lines / 500 labels par script, `request.security`
   limité à 40 appels (le script en utilise **3**).

---

## 6. Utilisation

1. TradingView → **Pine Editor** → coller `GOLD_SMC_ICT.pine` → **Add to chart**.
2. Vérifiez le mode instrument dans le dashboard (`CFD` ou `FUTURES`).
3. Réglez les timeframes MTF selon votre unité de travail :

| Graphique | Higher TF | Trading TF | Entry TF |
|---|---|---|---|
| 1 min | 60 | 15 | 5 |
| 5 min | 240 | 60 | 15 |
| 15 min | D | 240 | 60 |

> **Important** : les timeframes HTF/MTF doivent être **supérieurs ou égaux** au timeframe du
> graphique. Le dashboard affiche `⚠ HTF/MTF < TF du graphique` si ce n'est pas le cas.

4. Choisissez un mode de signal :
   - **Conservateur** — sweep confirmé + zone + structure + alignement HTF, score ≥ seuil fort.
     Très peu de signaux.
   - **Équilibré** (défaut) — zone + structure + (sweep OU alignement HTF), score ≥ seuil intéressant.
   - **Agressif** — structure + (zone OU sweep), score ≥ seuil faible.
5. Alertes : **Once per bar close**.

### Lecture du score

| Score | Lecture |
|---|---|
| 0–39 | NO TRADE |
| 40–59 | Faible |
| 60–74 | Setup intéressant |
| 75–89 | Setup fort |
| 90–100 | Setup exceptionnel |

Les quatre seuils sont configurables.

---

## 7. Organisation du code

| Section | Contenu |
|---|---|
| 1 | Inputs (14 groupes) |
| 2 | Types (UDT `SessState`) |
| 3 | Instrument, volatilité, timeframes (MTF) |
| 4 | Structure de marché (pivots) |
| 5 | BOS / CHoCH |
| 6 | Order Blocks |
| 7 | Fair Value Gaps |
| 8 | Liquidité (pools, EQH / EQL) |
| 9 | Sessions |
| 10 | Liquidity Sweeps |
| 11 | Moteur de confluence |
| 12 | No-Trade Filter |
| 13 | Signaux |
| 14 | Entry / SL / TP |
| 15 | Plotting |
| 16 | Dashboard |
| 17 | Alertes |

L'ordre suit les dépendances réelles du calcul (Pine exige qu'un symbole soit défini avant usage) :
la volatilité et le MTF précèdent la structure, les sessions précèdent les sweeps — car les extrêmes
de session alimentent les pools de liquidité.

**Performance** : aucune boucle sur l'historique complet ; les seules boucles portent sur des
tableaux plafonnés (≤ 3 zones par côté, ≤ 20 pools) ; tous les objets graphiques supprimés sont
explicitement `delete`és ; le dashboard n'est écrit que sur `barstate.islast` ; 3 appels
`request.security` au total.

---

## 8. Alertes disponibles

Bullish/Bearish **BOS** · Bullish/Bearish **CHoCH** · Bullish/Bearish **Liquidity Sweep** ·
Entrée en **OB** haussier/baissier · Entrée en **FVG** haussier/baissier · **BUY SETUP** ·
**SELL SETUP** · **Score au-dessus du seuil fort** · plus un message `alert()` enrichi
(symbole, TF, score, biais HTF/MTF, session, zone) déclenché uniquement sur un nouveau setup.

**Anti-doublon** : drapeau « niveau déjà cassé » sur la structure, retrait du pool de liquidité dès
qu'il est balayé, et pause minimale entre deux signaux.
