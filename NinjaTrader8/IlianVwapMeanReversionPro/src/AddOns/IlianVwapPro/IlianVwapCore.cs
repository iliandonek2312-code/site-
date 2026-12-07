// =============================================================================
//  ILIAN VWAP MEAN REVERSION PRO — Core calculation engine
//  Étape 1 : VWAP Engine (VWAP de session + écarts-types pondérés par le volume)
//
//  Ce fichier ne dépend d'AUCUNE API NinjaTrader : il ne contient que des
//  mathématiques et de la logique d'état. Il est compilé par NinjaTrader
//  (dossier bin\Custom\AddOns\IlianVwapPro) et testé hors plateforme
//  (tests/CoreTests). Compatible C# 5 (compilateur NinjaScript).
// =============================================================================

using System;
using System.Collections.Generic;

// -----------------------------------------------------------------------------
//  Enums publics, déclarés dans l'espace de noms global : NinjaTrader génère du
//  code (#region NinjaScript generated code) dans plusieurs espaces de noms qui
//  doit pouvoir référencer ces types sans qualification.
// -----------------------------------------------------------------------------

/// <summary>Mode de calcul demandé pour la VWAP.</summary>
public enum IlianVwapMode
{
    /// <summary>Approximation OHLCV : un point (prix représentatif, volume) par bougie.</summary>
    BarBased,
    /// <summary>Transaction par transaction (OnMarketData Last, Tick Replay requis en historique).</summary>
    TickBased
}

/// <summary>Prix représentatif d'une bougie en mode Bar-Based.</summary>
public enum IlianVwapPriceSource
{
    /// <summary>(H + L + C) / 3 — convention la plus répandue.</summary>
    Typical,
    /// <summary>(O + H + L + C) / 4.</summary>
    OHLC4,
    /// <summary>(H + L) / 2.</summary>
    HL2,
    /// <summary>Clôture.</summary>
    Close
}

namespace NinjaTrader.NinjaScript.AddOns.IlianVwapPro
{
    // =========================================================================
    //  WeightedStats : moyenne et variance pondérées, incrémentales et stables.
    //
    //  Algorithme de West (1979), version pondérée de Welford :
    //      W'    = W + w
    //      d     = x - mean
    //      mean' = mean + d * w / W'
    //      M2'   = M2 + w * d * (x - mean')
    //  Variance (population, pondérée) = M2 / W.
    //
    //  Pourquoi pas Σ(v·p²)/Σv − VWAP² ? Avec NQ ≈ 20 000 et des volumes
    //  cumulés de l'ordre de 10^6, Σ(v·p²) ≈ 4·10^14 : la soustraction de deux
    //  grands nombres presque égaux détruit une partie de la précision (perte
    //  catastrophique). West conserve la précision quelle que soit la taille
    //  de la session.
    //
    //  Merge() combine deux ensembles disjoints (Chan, Golub & LeVeque) :
    //      W     = Wa + Wb
    //      d     = mean_b - mean_a
    //      mean  = mean_a + d * Wb / W
    //      M2    = M2a + M2b + d² * Wa * Wb / W
    // =========================================================================
    public struct WeightedStats
    {
        private double sumWeight;
        private double mean;
        private double m2;
        private long count;

        public double SumWeight { get { return sumWeight; } }
        public double Mean { get { return mean; } }
        public double M2 { get { return m2; } }
        public long Count { get { return count; } }
        public bool IsEmpty { get { return sumWeight <= 0.0; } }

        /// <summary>Variance pondérée de population (Σw·(x−μ)² / Σw). 0 si vide.</summary>
        public double Variance
        {
            get
            {
                if (sumWeight <= 0.0)
                    return 0.0;
                double v = m2 / sumWeight;
                return v > 0.0 ? v : 0.0;   // bruit d'arrondi négatif impossible à afficher
            }
        }

        public double StdDev { get { return Math.Sqrt(Variance); } }

        public void Reset()
        {
            sumWeight = 0.0;
            mean = 0.0;
            m2 = 0.0;
            count = 0;
        }

        /// <summary>Ajoute une observation x de poids w. Les poids ≤ 0, NaN ou infinis sont ignorés.</summary>
        public void Add(double x, double w)
        {
            if (!(w > 0.0) || double.IsInfinity(w) || double.IsNaN(x) || double.IsInfinity(x))
                return;

            double newWeight = sumWeight + w;
            double delta = x - mean;
            double newMean = mean + delta * (w / newWeight);
            m2 += w * delta * (x - newMean);
            mean = newMean;
            sumWeight = newWeight;
            count++;
        }

        /// <summary>Fusionne un autre ensemble d'observations (disjoint) dans celui-ci.</summary>
        public void Merge(WeightedStats other)
        {
            if (other.sumWeight <= 0.0)
                return;
            if (sumWeight <= 0.0)
            {
                this = other;
                return;
            }

            double total = sumWeight + other.sumWeight;
            double delta = other.mean - mean;
            mean = mean + delta * (other.sumWeight / total);
            m2 = m2 + other.m2 + delta * delta * (sumWeight * other.sumWeight / total);
            sumWeight = total;
            count += other.count;
        }

        public static WeightedStats Combine(WeightedStats a, WeightedStats b)
        {
            WeightedStats r = a;
            r.Merge(b);
            return r;
        }
    }

    // =========================================================================
    //  VwapSnapshot : état VWAP/σ à un instant donné (fin de bougie ou provisoire).
    // =========================================================================
    public struct VwapSnapshot
    {
        /// <summary>Faux hors session ou tant qu'aucun volume n'a été accumulé.</summary>
        public bool IsValid;
        public double Vwap;
        public double StdDev;
        /// <summary>Volume cumulé de la session (somme des poids).</summary>
        public double Volume;
        /// <summary>Nombre d'observations : bougies (Bar-Based) ou transactions (Tick-Based).</summary>
        public long Observations;
        /// <summary>Vrai si la session a commencé avant le début des données chargées.</summary>
        public bool PartialSession;

        public static VwapSnapshot Invalid
        {
            get { return new VwapSnapshot(); }
        }

        public static VwapSnapshot FromStats(WeightedStats s, bool partialSession)
        {
            VwapSnapshot r = new VwapSnapshot();
            r.PartialSession = partialSession;
            if (s.IsEmpty)
                return r;
            r.IsValid = true;
            r.Vwap = s.Mean;
            r.StdDev = s.StdDev;
            r.Volume = s.SumWeight;
            r.Observations = s.Count;
            return r;
        }

        /// <summary>Bande = VWAP + multiplier·σ (multiplier négatif pour les bandes inférieures).</summary>
        public double Band(double multiplier)
        {
            return Vwap + multiplier * StdDev;
        }

        /// <summary>Distance en nombre d'écarts-types. NaN si σ est nul (début de session).</summary>
        public double DeviationInSigma(double price)
        {
            if (!IsValid || !(StdDev > 0.0))
                return double.NaN;
            return (price - Vwap) / StdDev;
        }
    }

    /// <summary>Une transaction (Last) reçue via OnMarketData.</summary>
    public struct TradePrint
    {
        public DateTime Time;
        public double Price;
        public double Volume;

        public TradePrint(DateTime time, double price, double volume)
        {
            Time = time;
            Price = price;
            Volume = volume;
        }
    }

    // =========================================================================
    //  TradeAttributionBuffer : rattache chaque transaction à la bonne bougie
    //  à partir de son HORODATAGE, et non de l'ordre d'arrivée des événements.
    //
    //  NinjaTrader documente que, en Tick Replay, OnMarketData est appelé APRÈS
    //  le OnBarUpdate qui construit la bougie ; en OnBarClose, la clôture d'une
    //  bougie est signalée par la première transaction de la bougie suivante.
    //  Sans attribution par horodatage, cette transaction serait comptée dans la
    //  mauvaise bougie. Règle utilisée : une bougie temporelle horodatée T (heure
    //  de FIN, convention NinjaTrader) contient les transactions de l'intervalle
    //  [T − période ; T[, soit  t < T.  Une transaction horodatée exactement T
    //  ouvre la bougie suivante (logique des bougies Minute/Second de NinjaTrader
    //  pour des données tick). Cette convention est vérifiée en conditions
    //  réelles par le compteur "bougies en écart" (VwapEngine.MismatchedBars).
    //
    //  - "horizon"  = heure de fin de la bougie en cours.
    //  - "inBar"    = statistiques des transactions t < horizon pas encore validées.
    //  - "overflow" = transactions t ≥ horizon (arrivées avant que OnBarUpdate
    //                 n'ait signalé la nouvelle bougie).
    // =========================================================================
    public sealed class TradeAttributionBuffer
    {
        private readonly List<TradePrint> overflow = new List<TradePrint>();
        private WeightedStats inBar;
        private DateTime horizon = DateTime.MinValue;
        private bool hasHorizon;
        private long lateTrades;

        public DateTime Horizon { get { return horizon; } }
        public WeightedStats InBar { get { return inBar; } }
        public int OverflowCount { get { return overflow.Count; } }
        /// <summary>Transactions arrivées après la validation de leur bougie (attribuées à la bougie suivante).</summary>
        public long LateTrades { get { return lateTrades; } }

        /// <summary>Vrai si une transaction horodatée tradeTime appartient à la bougie qui finit à barEndTime.</summary>
        public static bool BelongsTo(DateTime tradeTime, DateTime barEndTime)
        {
            return tradeTime < barEndTime;
        }

        public void Clear()
        {
            overflow.Clear();
            inBar.Reset();
            horizon = DateTime.MinValue;
            hasHorizon = false;
            lateTrades = 0;
        }

        public void AddTrade(TradePrint trade)
        {
            if (!(trade.Volume > 0.0))
                return;
            if (hasHorizon && BelongsTo(trade.Time, horizon))
                inBar.Add(trade.Price, trade.Volume);
            else
                overflow.Add(trade);
        }

        /// <summary>
        /// Valide la bougie qui se termine à <paramref name="barEndTime"/> : renvoie les
        /// statistiques de toutes les transactions t < barEndTime et les retire du tampon.
        /// </summary>
        public WeightedStats TakeUpTo(DateTime barEndTime)
        {
            WeightedStats result = inBar;
            inBar.Reset();

            if (overflow.Count > 0)
            {
                int write = 0;
                for (int i = 0; i < overflow.Count; i++)
                {
                    TradePrint t = overflow[i];
                    if (BelongsTo(t.Time, barEndTime))
                        result.Add(t.Price, t.Volume);
                    else
                        overflow[write++] = t;
                }
                overflow.RemoveRange(write, overflow.Count - write);
            }
            return result;
        }

        /// <summary>
        /// Déclare l'heure de fin de la nouvelle bougie en cours. Les transactions en
        /// attente dont t < newHorizon sont rattachées à cette bougie.
        /// </summary>
        public void SetHorizon(DateTime newHorizon, DateTime previousBarEnd)
        {
            horizon = newHorizon;
            hasHorizon = true;

            if (overflow.Count == 0)
                return;

            int write = 0;
            for (int i = 0; i < overflow.Count; i++)
            {
                TradePrint t = overflow[i];
                if (BelongsTo(t.Time, newHorizon))
                {
                    if (BelongsTo(t.Time, previousBarEnd))
                        lateTrades++;
                    inBar.Add(t.Price, t.Volume);
                }
                else
                {
                    overflow[write++] = t;
                }
            }
            overflow.RemoveRange(write, overflow.Count - write);
        }
    }

    // =========================================================================
    //  VwapEngine : machine à états "session → bougies → observations".
    //
    //  Protocole d'appel (identique quel que soit Calculate) :
    //
    //   1. À la PREMIÈRE mise à jour d'une nouvelle bougie N :
    //        a. FinalizeBar(...)  pour la bougie N−1 avec ses valeurs DÉFINITIVES
    //           (index [1] dans NinjaScript) → renvoie le snapshot final de N−1 ;
    //        b. BeginBar(...)     pour la bougie N (nouvelle session ? en session ?).
    //   2. À CHAQUE mise à jour de la bougie N :
    //        Evaluate(...)        → snapshot provisoire (définitif si OnBarClose).
    //
    //  Une bougie n'est intégrée dans l'état "validé" qu'une seule fois, avec ses
    //  valeurs finales. Les mises à jour intrabar ne touchent jamais l'état
    //  validé : impossible de compter deux fois un volume, et le résultat final
    //  d'une bougie est identique en OnBarClose, OnEachTick ou OnPriceChange.
    // =========================================================================
    public sealed class VwapEngine
    {
        private readonly bool tickMode;
        private readonly TradeAttributionBuffer trades = new TradeAttributionBuffer();

        private WeightedStats committed;      // observations validées de la session courante
        private bool sessionActive;
        private bool currentBarInSession;
        private bool partialSession;
        private bool hasCurrentBar;
        private DateTime currentBarEnd = DateTime.MinValue;
        private int barsInSession;            // bougies de la session, bougie courante incluse
        private int sessionCount;

        // Diagnostic du mode Tick-Based : couverture volume transactions / volume bougies.
        private double sessionBarVolume;
        private double sessionTickVolume;
        private long mismatchedBars;          // bougies dont volume transactions ≠ volume bougie
        private long checkedBars;

        public VwapEngine(bool tickBased)
        {
            tickMode = tickBased;
        }

        public bool IsTickMode { get { return tickMode; } }
        public bool SessionActive { get { return sessionActive; } }
        public bool CurrentBarInSession { get { return currentBarInSession; } }
        public bool PartialSession { get { return partialSession; } }
        public int BarsInSession { get { return barsInSession; } }
        public int SessionCount { get { return sessionCount; } }
        public WeightedStats Committed { get { return committed; } }
        public double SessionBarVolume { get { return sessionBarVolume; } }
        public double SessionTickVolume { get { return sessionTickVolume; } }
        public long LateTrades { get { return trades.LateTrades; } }
        /// <summary>Tick-Based : bougies validées dont le volume des transactions diffère du volume de la bougie.</summary>
        public long MismatchedBars { get { return mismatchedBars; } }
        /// <summary>Tick-Based : bougies validées contrôlées (volume bougie &gt; 0).</summary>
        public long CheckedBars { get { return checkedBars; } }

        /// <summary>Volume transactions / volume bougies sur les bougies validées de la session (NaN si indisponible).</summary>
        public double TickVolumeCoverage
        {
            get
            {
                if (!tickMode || !(sessionBarVolume > 0.0))
                    return double.NaN;
                return sessionTickVolume / sessionBarVolume;
            }
        }

        public void Reset()
        {
            committed.Reset();
            trades.Clear();
            sessionActive = false;
            currentBarInSession = false;
            partialSession = false;
            hasCurrentBar = false;
            currentBarEnd = DateTime.MinValue;
            barsInSession = 0;
            sessionCount = 0;
            sessionBarVolume = 0.0;
            sessionTickVolume = 0.0;
            mismatchedBars = 0;
            checkedBars = 0;
        }

        // ---------------------------------------------------------------- Tick

        /// <summary>Transaction reçue (MarketDataType.Last). Ignorée en mode Bar-Based.</summary>
        public void AddTrade(DateTime time, double price, double volume)
        {
            if (!tickMode)
                return;
            trades.AddTrade(new TradePrint(time, price, volume));
        }

        // ---------------------------------------------------------------- Bars

        /// <summary>
        /// Valide la bougie précédente avec ses valeurs définitives.
        /// barPrice/barVolume : utilisés en Bar-Based (et pour le diagnostic en Tick-Based).
        /// barEndTime : heure de fin de la bougie (utilisée en Tick-Based).
        /// Renvoie le snapshot définitif de cette bougie.
        /// </summary>
        public VwapSnapshot FinalizeBar(double barPrice, double barVolume, DateTime barEndTime)
        {
            if (!hasCurrentBar)
                return VwapSnapshot.Invalid;

            if (tickMode)
            {
                WeightedStats barTrades = trades.TakeUpTo(barEndTime);
                if (barVolume > 0.0)
                {
                    checkedBars++;
                    // Volumes entiers sur les futures CME : tolérance d'un demi-contrat.
                    if (Math.Abs(barTrades.SumWeight - barVolume) > 0.5)
                        mismatchedBars++;
                }
                if (currentBarInSession && sessionActive)
                {
                    committed.Merge(barTrades);
                    sessionTickVolume += barTrades.SumWeight;
                    if (barVolume > 0.0)
                        sessionBarVolume += barVolume;
                }
            }
            else if (currentBarInSession && sessionActive)
            {
                committed.Add(barPrice, barVolume);
            }

            hasCurrentBar = false;

            if (!(currentBarInSession && sessionActive))
                return VwapSnapshot.Invalid;
            return VwapSnapshot.FromStats(committed, partialSession);
        }

        /// <summary>
        /// Démarre une nouvelle bougie.
        /// isNewSession : première bougie d'une session (Bars.IsFirstBarOfSession).
        /// inSession    : la bougie appartient à une session suivie.
        /// sessionStartedBeforeData : la session a commencé avant la première donnée chargée.
        /// barEndTime   : heure de fin de la bougie (horodatage NinjaTrader).
        /// previousBarEnd : heure de fin de la bougie précédente (DateTime.MinValue si aucune).
        /// </summary>
        public void BeginBar(bool isNewSession, bool inSession, bool sessionStartedBeforeData,
                             DateTime barEndTime, DateTime previousBarEnd)
        {
            if (!inSession)
            {
                sessionActive = false;
            }
            else if (isNewSession || !sessionActive)
            {
                committed.Reset();
                sessionActive = true;
                partialSession = sessionStartedBeforeData;
                barsInSession = 0;
                sessionCount++;
                sessionBarVolume = 0.0;
                sessionTickVolume = 0.0;
            }

            currentBarInSession = inSession;
            if (inSession)
                barsInSession++;

            hasCurrentBar = true;
            currentBarEnd = barEndTime;

            if (tickMode)
                trades.SetHorizon(barEndTime, previousBarEnd);
        }

        /// <summary>
        /// Snapshot de la bougie en cours = observations validées ⊕ bougie en cours.
        /// Bar-Based : la bougie en cours est (barPrice, barVolume).
        /// Tick-Based : la bougie en cours est l'ensemble des transactions t ≤ fin de bougie.
        /// N'altère jamais l'état validé.
        /// </summary>
        public VwapSnapshot Evaluate(double barPrice, double barVolume)
        {
            if (!hasCurrentBar || !currentBarInSession || !sessionActive)
                return VwapSnapshot.Invalid;

            WeightedStats preview = committed;
            if (tickMode)
                preview.Merge(trades.InBar);
            else
                preview.Add(barPrice, barVolume);

            return VwapSnapshot.FromStats(preview, partialSession);
        }

        // -------------------------------------------------------------- Helpers

        public static double RepresentativePrice(IlianVwapPriceSource source,
                                                 double open, double high, double low, double close)
        {
            switch (source)
            {
                case IlianVwapPriceSource.OHLC4:
                    return (open + high + low + close) / 4.0;
                case IlianVwapPriceSource.HL2:
                    return (high + low) / 2.0;
                case IlianVwapPriceSource.Close:
                    return close;
                default:
                    return (high + low + close) / 3.0;
            }
        }
    }
}
