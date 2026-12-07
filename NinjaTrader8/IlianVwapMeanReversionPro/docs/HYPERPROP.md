# Compatibilité HyperProp (section 16 du cahier des charges)

> Vérification faite le 6 décembre 2026 sur la documentation **publique** d'HyperProp.
> Rien de ce qui suit ne remplace une confirmation écrite d'HyperProp et de votre prop firm,
> ni le test réel exigé par le cahier des charges.

## 1. Ce qu'est HyperProp, d'après ses propres pages

| Constat | Source |
|---|---|
| HyperProp n'est **pas une prop firm** : c'est « la plateforme » utilisée pour trader les comptes détenus auprès de prop firms. | [hyperprop.com (FAQ)](https://www.hyperprop.com/) |
| Société technologique qui **licencie sa plateforme** à des prop firms (MyFundedFutures, Atlas Funded, Traders Launch, Top One Futures, Alpha Funded sont listées). | [Conditions, §4](https://www.hyperprop.com/terms/), [Prop firms](https://www.hyperprop.com/prop-firms/) |
| La plateforme est un **terminal web** (« Web terminal — the full platform, in a modern browser »). | [Availability and current limits](https://www.hyperprop.com/help/availability-and-current-limits/) |
| **Toutes les transactions sont simulées**, exécutées contre un flux CME licencié en direct ; aucun ordre n'est routé vers une bourse ou un courtier. | [What is Hyperprop](https://www.hyperprop.com/help/what-is-hyperprop/), [Conditions, §4](https://www.hyperprop.com/terms/) |
| Prix **top of book** uniquement ; la profondeur du carnet n'est pas en direct. | [Availability and current limits](https://www.hyperprop.com/help/availability-and-current-limits/) |
| NQ, MNQ, GC et MGC font partie des produits listés ; les marchés accessibles sont choisis par la prop firm. | [What you can trade](https://www.hyperprop.com/help/what-you-can-trade/) |
| Interdit : « automated systems, bots, scrapers, or crawlers unless explicitly permitted ». Une API de trading existe (clé personnelle, données de marché non incluses). | [Conditions, §12](https://www.hyperprop.com/terms/), [API docs](https://docs.hyperprop.com/introduction) |
| **NinjaTrader n'est mentionné nulle part** (accueil, centre d'aide, conditions, documentation API). | pages ci-dessus |

## 1 bis. Mise à jour : Hyperprop Scripts (option B retenue)

| Constat | Source |
|---|---|
| Le terminal permet d'écrire ses propres indicateurs en **JavaScript** (« Hyperprop Scripts ») : une fonction `compute` parcourt les bougies du graphique et renvoie des lignes ou histogrammes ; réglages `input.int/source/bool/color/string/select` ; limite d'une seconde de calcul. | [Write your own indicator with Hyperprop Scripts](https://www.hyperprop.com/help/write-your-own-indicator-with-hyperprop-scripts/) |
| Les indicateurs intégrés sont écrits dans ce même langage ; leur code est consultable (*View code*). Le code du RSI confirme `compute(bars, inputs, hp)`, `b.c`, `{ plots: [{ title, values, color, width }] }`. | Terminal (code transmis par l'utilisateur) |
| Un NinjaScript (C#) **ne peut pas** être compilé dans Hyperprop (constaté par l'utilisateur). | — |

**Décision (option B)** : l'indicateur est porté en Hyperprop Script pour s'afficher directement
sur les graphiques Hyperprop, avec les données du terminal →
[`HyperProp/IlianVwapMeanReversionPro/`](../../../HyperProp/IlianVwapMeanReversionPro/README.md).
Conséquences : calcul **Bar-Based uniquement** (un script reçoit des bougies, pas les transactions) ;
module Order Flow *MODULE UNAVAILABLE*. La version NinjaTrader 8 reste valable pour un usage
NinjaTrader avec son propre flux.

## 2. Conséquences pour l'indicateur (version NinjaTrader 8)

1. **Pas de « NinjaTrader 8 connecté à HyperProp »** d'après les informations publiques : un
   indicateur NinjaScript s'exécute dans NinjaTrader, sur le flux de la connexion NinjaTrader.
   Il ne peut ni s'afficher dans le terminal web HyperProp ni lire ses données.
2. Les exigences de la section 16 qui supposent ce lien (« compatibilité avec les flux fournis par
   HyperProp », « environnement NinjaTrader 8 utilisé via HyperProp ») **ne peuvent pas être
   satisfaites telles quelles**. Je ne les déclare donc pas satisfaites.
3. Ce qui reste possible, et cohérent avec « outil d'analyse indépendant, sans automatisation » :
   - **NinjaTrader 8** avec sa **propre** connexion de données CME (fournisseur pris en charge par
     NinjaTrader) pour l'analyse : VWAP, bandes, puis signaux aux étapes suivantes ;
   - **HyperProp** (navigateur) pour passer les ordres **à la main**.
   - L'indicateur n'a besoin d'aucune API externe ni d'aucune licence. Il n'envoie aucun ordre et ne
     touche jamais au compte HyperProp : l'interdiction des bots ne le concerne pas tel qu'il est conçu.
4. **Cohérence des prix** : les deux sources viennent de la CME, mais vérifiez que vous regardez le
   **même contrat** (échéance, date de roll ; voir la page HyperProp « contract rolls and expiry ») et
   la même définition de session. Une VWAP calculée sur NinjaTrader ne sera identique à aucune VWAP
   affichée par HyperProp que si volumes et sessions sont identiques.
5. **Order Flow (module 6)** : le Tick Replay de NinjaTrader fournit, pour chaque transaction, le
   meilleur bid/ask au moment de la transaction, **si le fournisseur NinjaTrader les fournit**
   (sinon NinjaTrader substitue Bid = Last, Ask = Bid + 1 tick : le module détectera ce cas et
   affichera *MODULE UNAVAILABLE*). Cela dépend du fournisseur connecté à NinjaTrader, pas d'HyperProp,
   qui n'offre ni profondeur de carnet ni outil Order Flow.

## 3. Ce que je n'ai PAS pu vérifier

- Les conditions contractuelles de **votre** prop firm (usage d'outils tiers d'analyse, éventuelle
  offre NinjaTrader séparée pour un autre type de compte).
- Les pages HyperProp non publiques (espace client, contrat signé).
- Un test réel : je n'ai accès ni à NinjaTrader ni à un compte HyperProp.

## 4. À faire de votre côté (bloquant pour valider la section 16)

1. Confirmer quelle plateforme vous utilisez réellement : terminal web HyperProp, ou compte de votre
   prop firm **directement dans NinjaTrader** (connexion Rithmic, Tradovate, CQG ou autre fournie par la
   firme) ? Ce n'est pas le même environnement.
2. Demander par écrit à HyperProp et à votre prop firm : (a) s'il existe une connexion NinjaTrader 8 pour
   votre compte ; (b) si l'utilisation d'un indicateur d'analyse tiers sur une autre plateforme est permise.
3. Choisir le fournisseur de données NinjaTrader (historique tick et bid/ask disponibles ?).
4. Test réel sur compte démo / environnement autorisé : sections A à F de
   [VALIDATION_ETAPES_1_2.md](VALIDATION_ETAPES_1_2.md), puis comparer pendant une séance le prix
   NinjaTrader et le prix HyperProp du **même contrat** (écart attendu : nul hors latence).
