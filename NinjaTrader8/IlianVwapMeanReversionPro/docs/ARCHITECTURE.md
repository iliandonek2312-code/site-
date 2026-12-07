# Architecture et feuille de route

## 1. Principes

1. **Calculs séparés de NinjaTrader.** Toute la logique (statistiques, détection, score, signaux,
   statistiques de performance) vit dans des classes C# pures sous `AddOns/IlianVwapPro/`. Elles sont
   testables hors plateforme et réutilisables par une stratégie de backtest. L'indicateur ne fait que
   lire les données NinjaTrader, appeler les moteurs et afficher.
2. **Une bougie close ne change plus.** Chaque module expose un état *provisoire* (bougie en cours)
   et un état *validé* (bougie close), selon le protocole `FinalizeBar → BeginBar → Evaluate` du
   `VwapEngine`. Un signal confirmé est écrit une fois et n'est jamais réécrit.
3. **Pas de données inventées.** Un module dont les données manquent se déclare `Unavailable`
   (avec la raison), rapporte 0 point, et le score est renormalisé sur les modules disponibles.
4. **C# 5, API documentée uniquement.** Chaque appel NinjaTrader est vérifié dans le Help Guide ;
   la compilation de contrôle refuse toute syntaxe C# 6+.
5. **Chaque étape est livrée avec ses tests** dans `tests/CoreTests` et un ajout à la procédure
   de validation.

## 2. Couches

```
NinjaTrader (Bars, OnBarUpdate, OnMarketData, Tick Replay, SessionIterator)
        │
        ▼
Indicators/ILIAN/IlianVwapMeanReversionPro.cs   ← adaptateur : lit NT, appelle les moteurs, plots, rendu
        │
        ▼
AddOns/IlianVwapPro/  (C# pur, testé hors plateforme)
  IlianVwapCore.cs        [étape 1 ✔]  WeightedStats, VwapEngine, TradeAttributionBuffer
  ExtensionDetector.cs    [étape 3]    distance VWAP (pts, ticks, σ), vitesse, bougies consécutives, ATR, niveaux
  ReversalDetector.cs     [étape 4]    rejet de bande, réintégration, pin bar, engulfing, momentum, divergence RSI ; états Forming/Confirmed/Invalidated
  TrendFilter.cs          [étape 5]    EMA20/50, ADX, ATR, pente VWAP, phases directionnelles ; mode Bloquer / Pénaliser
  OrderFlow.cs            [préparé]    IOrderFlowSource + Availability ; implémentations futures (delta, imbalances, absorption, exhaustion)
  ScoringEngine.cs        [étape 6]    poids configurables, normalisation sur modules actifs ET disponibles, classes NO SETUP → HIGH CONFLUENCE
  SignalEngine.cs         [étape 6]    BUY / SELL / WAIT, conditions obligatoires, mode intrabar provisoire vs confirmé, journal immuable
  TradeLevels.cs          [étape 6]    TP1 (bande intermédiaire), TP2 (VWAP), TP3 optionnel, invalidation, distances en ticks, R/R
  Alerts.cs               [étape 7]    ±2σ, ±3σ, rejet VWAP, BUY/SELL confirmés, score > seuil ; anti-répétition par identifiant de setup
  Presets.cs              [étape 7]    NQ / GC : valeurs de départ documentées, non « optimisées »
  SignalJournal.cs        [étape 8]    historique des signaux, statistiques (BUY/SELL, taux de réussite, PF, espérance, DD max) par instrument / timeframe / session
        │
        ▼
Dashboard (OnRender, SharpDX) [étape 7]   interface sombre compacte, position et taille réglables
```

## 3. Feuille de route et critères de validation

| Étape | Contenu | Critère de passage |
|---|---|---|
| 1 ✔ livrée | VWAP Engine (VWAP, σ, bandes, Bar/Tick, sessions) | Procédure A–D validée par vous |
| 2 | Tests des bandes (rendu, masquage, multiplicateurs, CSV, mesure Bar vs Tick sur NQ/GC) | Procédure E–F validée ; écarts Bar/Tick mesurés |
| 3 | Extension Detector | Niveaux faible/modéré/important/extrême reproductibles et vérifiables dans le CSV ; temps de chauffe en début de session |
| 4 | Reversal Detector | Chaque condition activable seule ; états Forming → Confirmed / Invalidated sans réécriture |
| 5 | Trend Filter | Blocage/pénalité vérifiés sur des journées de tendance marquée NQ et GC |
| 6 | Scoring + Signal Engine + niveaux | Score renormalisé, signal uniquement après conditions obligatoires, aucun signal confirmé modifié |
| 7 | Dashboard + Alertes + Presets | Dashboard déplaçable/redimensionnable ; une seule alerte par setup |
| 8 | Tests historiques et temps réel | Statistiques par instrument/timeframe/session ; résultats « indicateur » séparés d'une stratégie avec commissions et slippage |

## 4. Order Flow (module 6) : ce qui est prévu

- Source unique : `OnMarketData` (Last) en Tick Replay et en temps réel, avec `Bid` / `Ask` au
  moment de la transaction (Help Guide : seul le meilleur bid/ask est rejoué ; pas de volumes bid/ask
  historiques).
- **Disponibilité détectée, jamais supposée** : sans Tick Replay, ou si NinjaTrader a substitué les
  bid/ask (Bid = Last et Ask = Bid + 1 tick de façon systématique), le module affiche
  *MODULE UNAVAILABLE* et donne 0 point.
- Aucune estimation à partir du volume des bougies (pas de « delta » fabriqué à partir d'OHLCV).

## 5. Backtest : indicateur ≠ stratégie

- Le journal des signaux (étape 8) mesure les signaux **à la clôture de la bougie de confirmation**,
  sans commissions ni slippage : ce sont des **statistiques d'indicateur**.
- Une stratégie séparée, sans envoi d'ordres réels, utilisant les sorties publiques de l'indicateur, sera
  exécutée dans le Strategy Analyzer avec commissions et slippage : ce sont des **statistiques de
  stratégie simulée**. Les deux ne seront jamais présentées ensemble comme un seul résultat.
- Contrôle d'absence de fuite du futur : même méthode que l'étape 1 (calcul sur données tronquées =
  calcul complet), appliquée aux signaux.
