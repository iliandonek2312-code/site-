// =============================================================================
//  Simulateur de flux NinjaTrader pour les tests (modèle, pas la plateforme).
//
//  Règles reproduites, d'après le Help Guide NinjaTrader 8 :
//   - bougies temporelles horodatées à leur FIN ; une transaction horodatée
//     exactement à la fin d'une bougie ouvre la suivante (intervalle [début ; fin[) ;
//   - historique sans Tick Replay : un seul OnBarUpdate par bougie, bougie complète ;
//   - OnBarClose en flux : la clôture de la bougie N est signalée par la première
//     transaction de N+1 (OnBarUpdate(N) puis ajout de N+1) ;
//   - OnPriceChange : OnBarUpdate seulement si le prix change (volume seul ignoré) ;
//   - Tick Replay : OnMarketData est appelé APRÈS le OnBarUpdate de la transaction
//     (l'ordre inverse est aussi testé, par robustesse).
// =============================================================================
using System;
using System.Collections.Generic;
using System.Linq;
using NinjaTrader.Cbi;
using NinjaTrader.Data;
using NinjaTrader.NinjaScript;
using NinjaTrader.NinjaScript.Indicators.ILIAN;

namespace IlianVwapPro.Tests
{
    public sealed record Trade(DateTime Time, double Price, long Volume);

    public sealed record SessionDef(DateTime Begin, DateTime End);

    public sealed class SimBar
    {
        public DateTime End;
        public double Open, High, Low, Close, Volume;
        public bool FirstOfSession;
        public int SessionIndex;
        public readonly List<Trade> Trades = new();
    }

    public enum Feed
    {
        /// <summary>Historique sans Tick Replay : bougies complètes, un OnBarUpdate par bougie.</summary>
        HistoricalBars,
        /// <summary>Flux transaction par transaction (temps réel, ou historique en Tick Replay).</summary>
        Ticks
    }

    public sealed class RunConfig
    {
        public IlianVwapMode Mode = IlianVwapMode.BarBased;
        public IlianVwapPriceSource PriceSource = IlianVwapPriceSource.Typical;
        public Calculate Calculate = Calculate.OnBarClose;
        public Feed Feed = Feed.HistoricalBars;
        public bool TickReplay;
        public bool Realtime;
        public bool MarketDataBeforeBarUpdate;
        public BarsPeriodType PeriodType = BarsPeriodType.Minute;
        public int PeriodValue = 1;
        public bool ExportCsv;
        public bool HideSessionConnector = true;
        public Action<IlianVwapMeanReversionPro> Customize;
    }

    public static class MarketGen
    {
        /// <summary>Transactions synthétiques type NQ : marche aléatoire au tick, volumes asymétriques,
        /// une partie des transactions horodatées EXACTEMENT sur une frontière de minute.</summary>
        public static List<Trade> Generate(int seed, IReadOnlyList<SessionDef> sessions, double startPrice, double tick)
        {
            var rng = new Random(seed);
            var trades = new List<Trade>();
            double price = startPrice;
            foreach (var s in sessions)
            {
                DateTime t = s.Begin;
                while (true)
                {
                    t = t.AddMilliseconds(rng.Next(20, 2500));
                    if (rng.NextDouble() < 0.04)
                    {
                        // frontière exacte de minute
                        var nextMinute = new DateTime(t.Year, t.Month, t.Day, t.Hour, t.Minute, 0).AddMinutes(1);
                        t = nextMinute;
                    }
                    if (t >= s.End) break;

                    int step = rng.Next(-3, 4);
                    if (rng.NextDouble() < 0.02) step *= 6;          // impulsion
                    price = Math.Max(tick, price + step * tick);
                    long vol = 1 + (long)Math.Floor(-Math.Log(1 - rng.NextDouble()) * 3);
                    if (rng.NextDouble() < 0.01) vol += rng.Next(50, 250); // gros lot
                    trades.Add(new Trade(t, price, vol));
                    if (rng.NextDouble() < 0.15)
                        trades.Add(new Trade(t, price + (rng.Next(0, 2) == 0 ? tick : -tick), 1 + rng.Next(0, 4))); // même horodatage
                }
                price += rng.Next(-40, 41) * tick; // gap entre sessions
            }
            return trades;
        }

        /// <summary>Construit les bougies selon la règle NinjaTrader [début ; fin[, ancrées sur l'ouverture de session.</summary>
        public static List<SimBar> BuildBars(List<Trade> trades, IReadOnlyList<SessionDef> sessions, BarsPeriodType type, int value)
        {
            TimeSpan period = type == BarsPeriodType.Second ? TimeSpan.FromSeconds(value) : TimeSpan.FromMinutes(value);
            var bars = new List<SimBar>();
            SimBar cur = null;
            foreach (var tr in trades)
            {
                int si = -1;
                for (int k = 0; k < sessions.Count; k++)
                    if (tr.Time >= sessions[k].Begin && tr.Time < sessions[k].End) { si = k; break; }
                if (si < 0) throw new InvalidOperationException("transaction hors session");
                var s = sessions[si];
                long n = (tr.Time - s.Begin).Ticks / period.Ticks;
                DateTime end = s.Begin + TimeSpan.FromTicks(period.Ticks * (n + 1));
                if (end > s.End) end = s.End;
                if (cur == null || cur.End != end)
                {
                    cur = new SimBar
                    {
                        End = end, Open = tr.Price, High = tr.Price, Low = tr.Price, Close = tr.Price, Volume = 0,
                        FirstOfSession = bars.Count == 0 || bars[^1].SessionIndex != si,
                        SessionIndex = si
                    };
                    bars.Add(cur);
                }
                cur.High = Math.Max(cur.High, tr.Price);
                cur.Low = Math.Min(cur.Low, tr.Price);
                cur.Close = tr.Price;
                cur.Volume += tr.Volume;
                cur.Trades.Add(tr);
            }
            return bars;
        }
    }

    public static class Driver
    {
        public static readonly Instrument Nq = new() { FullName = "NQ 12-26", MasterInstrument = new MasterInstrument { Name = "NQ", TickSize = 0.25 } };

        public static IlianVwapMeanReversionPro Run(RunConfig cfg, List<SimBar> bars, IReadOnlyList<SessionDef> sessions)
        {
            var ind = new IlianVwapMeanReversionPro();
            ind.SimConfigure(Nq, new BarsPeriod { BarsPeriodType = cfg.PeriodType, Value = cfg.PeriodValue }, cfg.TickReplay, "SIM US Index RTH");
            foreach (var s in sessions) ind.Bars.SimAddSession(s.Begin, s.End);

            ind.SimSetState(State.SetDefaults);
            ind.VwapMode = cfg.Mode;
            ind.PriceSource = cfg.PriceSource;
            ind.Calculate = cfg.Calculate;
            ind.ExportCsv = cfg.ExportCsv;
            ind.HideSessionConnector = cfg.HideSessionConnector;
            cfg.Customize?.Invoke(ind);
            ind.SimSetState(State.Configure);
            ind.SimSetState(State.DataLoaded);

            if (cfg.Feed == Feed.HistoricalBars)
            {
                ind.SimSetState(State.Historical);
                foreach (var b in bars)
                    ind.SimAppendBar(b.End, b.Open, b.High, b.Low, b.Close, b.Volume, b.FirstOfSession);
                for (int i = 0; i < bars.Count; i++)
                    ind.SimBarUpdate(i, true);
            }
            else
            {
                ind.SimSetState(cfg.Realtime ? State.Realtime : State.Historical);
                bool marketDataCalled = cfg.Realtime || cfg.TickReplay;
                int barIndex = -1;
                double lastPrice = double.NaN;
                for (int bi = 0; bi < bars.Count; bi++)
                {
                    var b = bars[bi];
                    for (int ti = 0; ti < b.Trades.Count; ti++)
                    {
                        var tr = b.Trades[ti];
                        bool newBar = ti == 0;
                        if (newBar)
                        {
                            if (cfg.Calculate == Calculate.OnBarClose && barIndex >= 0)
                            {
                                if (cfg.MarketDataBeforeBarUpdate && marketDataCalled) SendTrade(ind, tr);
                                ind.SimBarUpdate(barIndex, true); // clôture de la bougie précédente
                                ind.SimAppendBar(b.End, tr.Price, tr.Price, tr.Price, tr.Price, tr.Volume, b.FirstOfSession);
                                barIndex++;
                                if (!cfg.MarketDataBeforeBarUpdate && marketDataCalled) SendTrade(ind, tr);
                                lastPrice = tr.Price;
                                continue;
                            }
                            ind.SimAppendBar(b.End, tr.Price, tr.Price, tr.Price, tr.Price, tr.Volume, b.FirstOfSession);
                            barIndex++;
                        }
                        else
                        {
                            int last = ind.Count - 1;
                            ind.SimUpdateLastBar(Math.Max(ind.High.GetValueAt(last), tr.Price), Math.Min(ind.Low.GetValueAt(last), tr.Price),
                                                 tr.Price, ind.Volume.GetValueAt(last) + tr.Volume);
                        }

                        if (cfg.MarketDataBeforeBarUpdate && marketDataCalled) SendTrade(ind, tr);

                        bool callBarUpdate = cfg.Calculate switch
                        {
                            Calculate.OnEachTick => true,
                            Calculate.OnPriceChange => newBar || tr.Price != lastPrice,
                            _ => false
                        };
                        if (callBarUpdate) ind.SimBarUpdate(barIndex, newBar);
                        lastPrice = tr.Price;

                        if (!cfg.MarketDataBeforeBarUpdate && marketDataCalled) SendTrade(ind, tr);
                    }
                }
                // Fin des données : en OnBarClose la dernière bougie est traitée comme close (fin d'historique).
                if (cfg.Calculate == Calculate.OnBarClose && barIndex >= 0)
                    ind.SimBarUpdate(barIndex, true);
            }

            ind.SimSetState(State.Terminated);
            return ind;
        }

        private static void SendTrade(IlianVwapMeanReversionPro ind, Trade tr)
        {
            ind.SimMarketData(new MarketDataEventArgs { MarketDataType = MarketDataType.Last, Price = tr.Price, Volume = tr.Volume, Time = tr.Time, Bid = tr.Price - 0.25, Ask = tr.Price });
            // Bruit : événements Bid/Ask qui doivent être ignorés.
            ind.SimMarketData(new MarketDataEventArgs { MarketDataType = MarketDataType.Bid, Price = tr.Price - 0.25, Volume = 7, Time = tr.Time });
        }
    }

    /// <summary>Calculs de référence indépendants : deux passes, en decimal (28 chiffres).</summary>
    public static class Reference
    {
        public static double Price(IlianVwapPriceSource src, SimBar b) => src switch
        {
            IlianVwapPriceSource.OHLC4 => (b.Open + b.High + b.Low + b.Close) / 4.0,
            IlianVwapPriceSource.HL2 => (b.High + b.Low) / 2.0,
            IlianVwapPriceSource.Close => b.Close,
            _ => (b.High + b.Low + b.Close) / 3.0
        };

        public static (double vwap, double sigma) TwoPass(IEnumerable<(double price, double weight)> obs)
        {
            var list = obs.ToList();
            decimal sw = 0, spw = 0;
            foreach (var (p, w) in list) { sw += (decimal)w; spw += (decimal)p * (decimal)w; }
            decimal mean = spw / sw;
            decimal ss = 0;
            foreach (var (p, w) in list) { decimal d = (decimal)p - mean; ss += (decimal)w * d * d; }
            return ((double)mean, Math.Sqrt((double)(ss / sw)));
        }

        /// <summary>VWAP/σ Bar-Based attendus pour chaque bougie.</summary>
        public static List<(double vwap, double sigma)> BarBased(List<SimBar> bars, IlianVwapPriceSource src)
        {
            var result = new List<(double, double)>();
            var acc = new List<(double, double)>();
            foreach (var b in bars)
            {
                if (b.FirstOfSession) acc.Clear();
                acc.Add((Price(src, b), b.Volume));
                result.Add(TwoPass(acc));
            }
            return result;
        }

        /// <summary>VWAP/σ Tick-Based attendus : toutes les transactions de la session jusqu'à la fin de la bougie.</summary>
        public static List<(double vwap, double sigma)> TickBased(List<SimBar> bars)
        {
            var result = new List<(double, double)>();
            var acc = new List<(double, double)>();
            foreach (var b in bars)
            {
                if (b.FirstOfSession) acc.Clear();
                acc.AddRange(b.Trades.Select(t => (t.Price, (double)t.Volume)));
                result.Add(TwoPass(acc));
            }
            return result;
        }
    }
}
