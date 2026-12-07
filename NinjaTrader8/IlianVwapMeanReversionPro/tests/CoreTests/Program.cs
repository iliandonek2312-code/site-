// =============================================================================
//  Tests de l'étape 1 (VWAP Engine) et de la partie hors-plateforme de l'étape 2
//  (bandes). Lancer :  dotnet run --project tests/CoreTests
//  Code de sortie 0 = tous les tests passent.
// =============================================================================
using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using NinjaTrader.Data;
using NinjaTrader.NinjaScript;
using NinjaTrader.NinjaScript.AddOns.IlianVwapPro;
using NinjaTrader.NinjaScript.DrawingTools;
using NinjaTrader.NinjaScript.Indicators.ILIAN;

namespace IlianVwapPro.Tests
{
    public static class Program
    {
        private static int passed, failed;
        private static readonly List<string> notes = new();

        // Deux sessions type RTH (heure locale du simulateur).
        private static readonly SessionDef[] Sessions =
        {
            new(new DateTime(2026, 11, 30, 15, 30, 0), new DateTime(2026, 11, 30, 17, 30, 0)),
            new(new DateTime(2026, 12, 1, 15, 30, 0), new DateTime(2026, 12, 1, 17, 30, 0)),
        };

        public static int Main(string[] args)
        {
            CultureInfo.DefaultThreadCurrentCulture = CultureInfo.GetCultureInfo("fr-FR"); // virgule décimale : piège classique
            CultureInfo.CurrentCulture = CultureInfo.GetCultureInfo("fr-FR");
            string csvDir = args.Length > 0 ? args[0] : Path.Combine(Path.GetTempPath(), "ilian-vwap-tests");

            var trades = MarketGen.Generate(42, Sessions, 21000.00, 0.25);
            var bars1 = MarketGen.BuildBars(trades, Sessions, BarsPeriodType.Minute, 1);
            var bars5 = MarketGen.BuildBars(trades, Sessions, BarsPeriodType.Minute, 5);
            notes.Add($"Données synthétiques : {trades.Count} transactions, {bars1.Count} bougies 1 min, {bars5.Count} bougies 5 min, " +
                      $"{trades.Count(t => t.Time.Second == 0 && t.Time.Millisecond == 0)} transactions horodatées pile sur une frontière de minute.");

            Section("1. WeightedStats (moteur mathématique)");
            Test("Moyenne/variance pondérées = calcul deux passes (decimal)", WeightedStatsMatchesTwoPass);
            Test("Merge(A,B) = ajout séquentiel de A puis B", MergeEqualsSequential);
            Test("Poids nuls, négatifs, NaN ou infinis ignorés", InvalidWeightsIgnored);
            Test("Précision à l'échelle NQ (prix 21 000, 5·10^6 contrats)", PrecisionAtNqScale);

            Section("2. VWAP Bar-Based (indicateur complet via simulateur)");
            Test("Historique OnBarClose 1 min = référence (Typical)", () => BarModeMatchesReference(bars1, 1, IlianVwapPriceSource.Typical));
            Test("Historique OnBarClose 5 min = référence (Typical)", () => BarModeMatchesReference(bars5, 5, IlianVwapPriceSource.Typical));
            Test("Historique OnBarClose 1 min = référence (Close, OHLC4, HL2)", () =>
            {
                BarModeMatchesReference(bars1, 1, IlianVwapPriceSource.Close);
                BarModeMatchesReference(bars1, 1, IlianVwapPriceSource.OHLC4);
                BarModeMatchesReference(bars1, 1, IlianVwapPriceSource.HL2);
            });
            Test("Réinitialisation à chaque session", () => SessionReset(bars1));

            Section("3. Absence de repaint / de fuite du futur");
            Test("Temps réel OnEachTick : bougies closes IDENTIQUES (bit à bit) à l'historique", () => SameAsHistorical(bars1, Calculate.OnEachTick));
            Test("Temps réel OnPriceChange : IDENTIQUES (volume sans changement de prix inclus)", () => SameAsHistorical(bars1, Calculate.OnPriceChange));
            Test("Temps réel OnBarClose : IDENTIQUES", () => SameAsHistorical(bars1, Calculate.OnBarClose));
            Test("Calcul sur données tronquées à la bougie k = calcul complet à la bougie k", () => NoLookahead(bars1));

            Section("4. VWAP Tick-Based");
            Test("Tick Replay OnBarClose (OnMarketData après OnBarUpdate) = référence transactions", () => TickMode(bars1, Calculate.OnBarClose, false));
            Test("Tick Replay OnEachTick (OnMarketData après OnBarUpdate) = référence transactions", () => TickMode(bars1, Calculate.OnEachTick, false));
            Test("Ordre inverse (OnMarketData avant OnBarUpdate) : mêmes résultats", () =>
            {
                TickMode(bars1, Calculate.OnBarClose, true);
                TickMode(bars1, Calculate.OnEachTick, true);
            });
            Test("Tick Replay 5 min = référence transactions", () => TickMode(bars5, Calculate.OnBarClose, false, 5));
            Test("Tick-Based demandé SANS Tick Replay -> Bar-Based signalé, aucun mélange", TickModeWithoutReplayFallsBack);
            Test("Tick-Based sur bougies non temporelles -> Bar-Based signalé", TickModeOnTickBarsFallsBack);

            Section("5. Bandes (partie hors plateforme de l'étape 2)");
            Test("Bande k = VWAP ± m_k·σ, symétrie, ordre des bandes", () => BandsGeometry(bars1));
            Test("Masquage individuel : plot masqué, série interne toujours calculée", () => VisibilityToggles(bars1));
            Test("Trait entre sessions : coupé si option active, présent sinon", () => ConnectorOption(bars1));
            Test("Multiplicateurs personnalisés (0,5 / 1,5 / 2,5)", () => CustomMultipliers(bars1));

            Section("6. Diagnostic et export");
            Test("Session incomplète détectée (données chargées après l'ouverture)", PartialSessionDetected);
            Test("Panneau moteur : mode, session, VWAP, écart en σ", () => PanelContent(bars1));
            Test("Export CSV (culture fr-FR) : en-tête, une ligne par bougie close, point décimal", () => CsvExport(bars1, csvDir));

            Section("Information (pas un test) : Bar-Based vs Tick-Based");
            CompareBarVsTick(bars1);

            Console.WriteLine();
            foreach (var n in notes) Console.WriteLine("  note: " + n);
            Console.WriteLine();
            Console.WriteLine($"RÉSULTAT : {passed} réussis, {failed} échoués");
            return failed == 0 ? 0 : 1;
        }

        // ------------------------------------------------------------------ framework

        private static void Section(string title) { Console.WriteLine(); Console.WriteLine("== " + title); }

        private static void Test(string name, Action body)
        {
            try { body(); passed++; Console.WriteLine("  [OK]    " + name); }
            catch (Exception ex) { failed++; Console.WriteLine("  [ÉCHEC] " + name + "\n          " + ex.Message.Replace("\n", "\n          ")); }
        }

        private static void Assert(bool cond, string message) { if (!cond) throw new Exception(message); }

        private static void Close(double expected, double actual, double tol, string what)
        {
            if (double.IsNaN(expected) || double.IsNaN(actual) || Math.Abs(expected - actual) > tol)
                throw new Exception($"{what} : attendu {expected:R}, obtenu {actual:R} (écart {Math.Abs(expected - actual):E2} > {tol:E1})");
        }

        // ------------------------------------------------------------------ 1. WeightedStats

        private static void WeightedStatsMatchesTwoPass()
        {
            var rng = new Random(7);
            for (int run = 0; run < 50; run++)
            {
                var obs = Enumerable.Range(0, rng.Next(1, 500)).Select(_ => (100 + rng.NextDouble() * 50, 1.0 + rng.Next(0, 300))).ToList();
                var ws = new WeightedStats();
                foreach (var (p, w) in obs) ws.Add(p, w);
                var (m, s) = Reference.TwoPass(obs);
                Close(m, ws.Mean, 1e-10, "moyenne");
                Close(s, ws.StdDev, 1e-9, "écart-type");
                Close(obs.Sum(o => o.Item2), ws.SumWeight, 0, "somme des poids");
                Assert(ws.Count == obs.Count, "compte d'observations");
            }
        }

        private static void MergeEqualsSequential()
        {
            var rng = new Random(11);
            for (int run = 0; run < 50; run++)
            {
                var a = Enumerable.Range(0, rng.Next(0, 200)).Select(_ => (21000 + rng.Next(-400, 400) * 0.25, 1.0 + rng.Next(0, 50))).ToList();
                var b = Enumerable.Range(0, rng.Next(0, 200)).Select(_ => (21000 + rng.Next(-400, 400) * 0.25, 1.0 + rng.Next(0, 50))).ToList();
                var seq = new WeightedStats(); foreach (var (p, w) in a.Concat(b)) seq.Add(p, w);
                var sa = new WeightedStats(); foreach (var (p, w) in a) sa.Add(p, w);
                var sb = new WeightedStats(); foreach (var (p, w) in b) sb.Add(p, w);
                var merged = WeightedStats.Combine(sa, sb);
                Close(seq.Mean, merged.Mean, 1e-9, "moyenne fusionnée");
                Close(seq.StdDev, merged.StdDev, 1e-8, "σ fusionné");
                Assert(seq.Count == merged.Count, "compte fusionné");
            }
        }

        private static void InvalidWeightsIgnored()
        {
            var ws = new WeightedStats();
            ws.Add(100, 0); ws.Add(100, -5); ws.Add(100, double.NaN); ws.Add(100, double.PositiveInfinity); ws.Add(double.NaN, 3);
            Assert(ws.IsEmpty && ws.Count == 0, "aucune observation ne doit être retenue");
            Assert(ws.Variance == 0 && ws.StdDev == 0, "variance d'un ensemble vide = 0");
            var snap = VwapSnapshot.FromStats(ws, false);
            Assert(!snap.IsValid, "snapshot vide doit être invalide");
            Assert(double.IsNaN(snap.DeviationInSigma(100)), "écart en σ indéfini si invalide");
        }

        private static void PrecisionAtNqScale()
        {
            var rng = new Random(3);
            var obs = new List<(double, double)>();
            double naiveSpv = 0, naiveSp2v = 0, naiveSv = 0;
            var ws = new WeightedStats();
            for (int i = 0; i < 200_000; i++)
            {
                double p = 21000 + rng.Next(-80, 81) * 0.25; // σ ≈ 11,5 pts
                double v = 1 + rng.Next(0, 49);
                obs.Add((p, v)); ws.Add(p, v);
                naiveSpv += p * v; naiveSp2v += p * p * v; naiveSv += v;
            }
            var (m, s) = Reference.TwoPass(obs);
            double naiveSigma = Math.Sqrt(Math.Max(0, naiveSp2v / naiveSv - Math.Pow(naiveSpv / naiveSv, 2)));
            Close(m, ws.Mean, 1e-8, "VWAP (West)");
            Close(s, ws.StdDev, 1e-8, "σ (West)");
            notes.Add($"Précision σ sur {obs.Count:N0} obs. / {ws.SumWeight:N0} contrats : West écart {Math.Abs(s - ws.StdDev):E1} pt, " +
                      $"formule naïve Σv·p²/Σv − VWAP² écart {Math.Abs(s - naiveSigma):E1} pt.");
        }

        // ------------------------------------------------------------------ 2. Bar-Based

        private static IlianVwapMeanReversionPro RunBars(List<SimBar> bars, int period, IlianVwapPriceSource src = IlianVwapPriceSource.Typical,
                                                         Action<IlianVwapMeanReversionPro> customize = null, bool hideConnector = true)
            => Driver.Run(new RunConfig { PriceSource = src, PeriodValue = period, Customize = customize, HideSessionConnector = hideConnector }, bars, Sessions);

        private static void BarModeMatchesReference(List<SimBar> bars, int period, IlianVwapPriceSource src)
        {
            var ind = RunBars(bars, period, src);
            var expected = Reference.BarBased(bars, src);
            for (int i = 0; i < bars.Count; i++)
            {
                Assert(ind.ValidSeries.GetValueAt(i), $"bougie {i} invalide");
                Close(expected[i].vwap, ind.VwapSeries.GetValueAt(i), 1e-8, $"VWAP bougie {i} ({src})");
                Close(expected[i].sigma, ind.SigmaSeries.GetValueAt(i), 1e-8, $"σ bougie {i} ({src})");
            }
            Assert(!ind.IsTickModeEffective, "mode effectif doit être Bar-Based");
        }

        private static void SessionReset(List<SimBar> bars)
        {
            var ind = RunBars(bars, 1);
            int first2 = bars.FindIndex(b => b.SessionIndex == 1);
            Assert(first2 > 0 && bars[first2].FirstOfSession, "début de session 2 introuvable");
            double p = Reference.Price(IlianVwapPriceSource.Typical, bars[first2]);
            Close(p, ind.VwapSeries.GetValueAt(first2), 1e-9, "VWAP 1re bougie de session = son prix typique");
            Close(0, ind.SigmaSeries.GetValueAt(first2), 1e-12, "σ 1re bougie de session = 0");
            Close(bars[first2].Volume, ind.SessionVolumeSeries.GetValueAt(first2), 0, "volume de session réinitialisé");
            // La session 2 ne dépend d'aucune donnée de la session 1.
            var onlyS2 = bars.Skip(first2).Select(b => b).ToList();
            var exp = Reference.BarBased(onlyS2, IlianVwapPriceSource.Typical);
            for (int k = 0; k < onlyS2.Count; k++)
                Close(exp[k].vwap, ind.VwapSeries.GetValueAt(first2 + k), 1e-8, $"VWAP session 2 bougie {k}");
        }

        // ------------------------------------------------------------------ 3. Repaint

        private static void SameAsHistorical(List<SimBar> bars, Calculate calc)
        {
            var hist = RunBars(bars, 1);
            var rt = Driver.Run(new RunConfig { Calculate = calc, Feed = Feed.Ticks, Realtime = true }, bars, Sessions);
            int closedBars = calc == Calculate.OnBarClose ? bars.Count : bars.Count - 1; // la dernière bougie temps réel n'est jamais close
            for (int i = 0; i < closedBars; i++)
            {
                if (hist.VwapSeries.GetValueAt(i) != rt.VwapSeries.GetValueAt(i) || hist.SigmaSeries.GetValueAt(i) != rt.SigmaSeries.GetValueAt(i)
                    || hist.Upper3Series.GetValueAt(i) != rt.Upper3Series.GetValueAt(i) || hist.Lower3Series.GetValueAt(i) != rt.Lower3Series.GetValueAt(i))
                    throw new Exception($"bougie {i} : historique {hist.VwapSeries.GetValueAt(i):R}/{hist.SigmaSeries.GetValueAt(i):R} " +
                                        $"≠ temps réel {rt.VwapSeries.GetValueAt(i):R}/{rt.SigmaSeries.GetValueAt(i):R}");
                for (int p = 0; p < 7; p++)
                    Assert(hist.Values[p].SimIsValidAt(i) == rt.Values[p].SimIsValidAt(i) && hist.Values[p].GetValueAt(i) == rt.Values[p].GetValueAt(i),
                        $"plot {p} bougie {i} différent entre historique et temps réel");
            }
        }

        private static void NoLookahead(List<SimBar> bars)
        {
            var full = RunBars(bars, 1);
            foreach (int k in new[] { 1, 2, 7, 60, bars.Count / 2, bars.FindIndex(b => b.SessionIndex == 1) + 1, bars.Count - 1 })
            {
                var prefix = bars.Take(k).ToList();
                var part = RunBars(prefix, 1);
                int i = k - 1;
                Assert(full.VwapSeries.GetValueAt(i) == part.VwapSeries.GetValueAt(i) && full.SigmaSeries.GetValueAt(i) == part.SigmaSeries.GetValueAt(i),
                       $"la valeur de la bougie {i} dépend de données postérieures (k={k})");
            }
        }

        // ------------------------------------------------------------------ 4. Tick-Based

        private static void TickMode(List<SimBar> bars, Calculate calc, bool marketDataFirst, int period = 1)
        {
            var ind = Driver.Run(new RunConfig
            {
                Mode = IlianVwapMode.TickBased, TickReplay = true, Feed = Feed.Ticks, Calculate = calc,
                MarketDataBeforeBarUpdate = marketDataFirst, PeriodValue = period
            }, bars, Sessions);
            Assert(ind.IsTickModeEffective, "le mode Tick-Based doit être effectif avec Tick Replay");
            var expected = Reference.TickBased(bars);
            for (int i = 0; i < bars.Count; i++)
            {
                Close(expected[i].vwap, ind.VwapSeries.GetValueAt(i), 1e-8, $"VWAP tick bougie {i}");
                Close(expected[i].sigma, ind.SigmaSeries.GetValueAt(i), 1e-8, $"σ tick bougie {i}");
            }
            string panel = Draw.SimObjects["IlianVwapPro_EnginePanel"].Text;
            Assert(panel.Contains("bougies en écart : 0 /"), "aucune bougie ne doit être en écart de volume :\n" + panel);
            Assert(panel.Contains("= 100.00 %"), "couverture volume transactions/bougies doit être 100 % :\n" + panel);
            Assert(panel.Contains("transactions tardives : 0"), "aucune transaction tardive :\n" + panel);
        }

        private static void TickModeWithoutReplayFallsBack()
        {
            var trades = MarketGen.Generate(5, Sessions, 21000, 0.25);
            var bars = MarketGen.BuildBars(trades, Sessions, BarsPeriodType.Minute, 1);
            var ind = Driver.Run(new RunConfig { Mode = IlianVwapMode.TickBased, TickReplay = false, Feed = Feed.HistoricalBars }, bars, Sessions);
            Assert(!ind.IsTickModeEffective, "sans Tick Replay le mode effectif doit être Bar-Based");
            string panel = Draw.SimObjects["IlianVwapPro_EnginePanel"].Text;
            Assert(panel.Contains("TICK-BASED INDISPONIBLE : Tick Replay désactivé"), "avertissement absent :\n" + panel);
            Assert(panel.Contains("Mode    : BAR-BASED"), "le mode affiché doit être BAR-BASED :\n" + panel);
            var exp = Reference.BarBased(bars, IlianVwapPriceSource.Typical);
            Close(exp[^1].vwap, ind.VwapSeries.GetValueAt(bars.Count - 1), 1e-8, "VWAP de repli Bar-Based");
        }

        private static void TickModeOnTickBarsFallsBack()
        {
            var ind = Driver.Run(new RunConfig { Mode = IlianVwapMode.TickBased, TickReplay = true, Feed = Feed.HistoricalBars, PeriodType = BarsPeriodType.Tick, PeriodValue = 500 },
                                 MarketGen.BuildBars(MarketGen.Generate(9, Sessions, 21000, 0.25), Sessions, BarsPeriodType.Minute, 1), Sessions);
            Assert(!ind.IsTickModeEffective, "bougies Tick : repli Bar-Based attendu");
            Assert(Draw.SimObjects["IlianVwapPro_EnginePanel"].Text.Contains("bougies non temporelles"), "avertissement absent");
        }

        // ------------------------------------------------------------------ 5. Bandes

        private static void BandsGeometry(List<SimBar> bars)
        {
            var ind = RunBars(bars, 1);
            for (int i = 0; i < bars.Count; i++)
            {
                double v = ind.VwapSeries.GetValueAt(i), s = ind.SigmaSeries.GetValueAt(i);
                Close(v + 1 * s, ind.Upper1Series.GetValueAt(i), 1e-9, "U1"); Close(v - 1 * s, ind.Lower1Series.GetValueAt(i), 1e-9, "L1");
                Close(v + 2 * s, ind.Upper2Series.GetValueAt(i), 1e-9, "U2"); Close(v - 2 * s, ind.Lower2Series.GetValueAt(i), 1e-9, "L2");
                Close(v + 3 * s, ind.Upper3Series.GetValueAt(i), 1e-9, "U3"); Close(v - 3 * s, ind.Lower3Series.GetValueAt(i), 1e-9, "L3");
                Assert(ind.Lower3Series.GetValueAt(i) <= ind.Lower2Series.GetValueAt(i) && ind.Lower2Series.GetValueAt(i) <= ind.Lower1Series.GetValueAt(i)
                    && ind.Lower1Series.GetValueAt(i) <= v && v <= ind.Upper1Series.GetValueAt(i)
                    && ind.Upper1Series.GetValueAt(i) <= ind.Upper2Series.GetValueAt(i) && ind.Upper2Series.GetValueAt(i) <= ind.Upper3Series.GetValueAt(i),
                    $"ordre des bandes incorrect bougie {i}");
                Close(ind.Upper2Series.GetValueAt(i) - v, v - ind.Lower2Series.GetValueAt(i), 1e-9, "symétrie ±2σ");
            }
        }

        private static void VisibilityToggles(List<SimBar> bars)
        {
            var ind = RunBars(bars, 1, customize: x => { x.ShowUpper2 = false; x.ShowLower3 = false; x.ShowVwap = false; });
            for (int i = 0; i < bars.Count; i++)
            {
                Assert(!ind.Values[0].SimIsValidAt(i) && !ind.Values[2].SimIsValidAt(i) && !ind.Values[6].SimIsValidAt(i), $"plot masqué tracé bougie {i}");
                Assert(ind.ValidSeries.GetValueAt(i) && ind.Upper2Series.GetValueAt(i) != 0 && ind.Lower3Series.GetValueAt(i) != 0, $"série interne absente bougie {i}");
                if (!bars[i].FirstOfSession)
                    Assert(ind.Values[1].SimIsValidAt(i) && ind.Values[3].SimIsValidAt(i) && ind.Values[4].SimIsValidAt(i) && ind.Values[5].SimIsValidAt(i),
                        $"plot visible absent bougie {i}");
            }
        }

        private static void ConnectorOption(List<SimBar> bars)
        {
            int first2 = bars.FindIndex(b => b.SessionIndex == 1);
            var cut = RunBars(bars, 1, hideConnector: true);
            var keep = RunBars(bars, 1, hideConnector: false);
            for (int p = 0; p < 7; p++)
            {
                Assert(!cut.Values[p].SimIsValidAt(0) && !cut.Values[p].SimIsValidAt(first2), $"plot {p} : 1re bougie de session tracée malgré l'option");
                Assert(cut.Values[p].SimIsValidAt(first2 + 1), $"plot {p} : 2e bougie de session absente");
                Assert(keep.Values[p].SimIsValidAt(first2), $"plot {p} : 1re bougie absente alors que l'option est désactivée");
            }
            Assert(cut.VwapSeries.GetValueAt(first2) == keep.VwapSeries.GetValueAt(first2), "l'option d'affichage ne doit pas changer le calcul");
        }

        private static void CustomMultipliers(List<SimBar> bars)
        {
            var ind = RunBars(bars, 1, customize: x => { x.BandMultiplier1 = 0.5; x.BandMultiplier2 = 1.5; x.BandMultiplier3 = 2.5; });
            int i = bars.Count - 1;
            double v = ind.VwapSeries.GetValueAt(i), s = ind.SigmaSeries.GetValueAt(i);
            Close(v + 0.5 * s, ind.Upper1Series.GetValueAt(i), 1e-9, "U(0,5)");
            Close(v - 1.5 * s, ind.Lower2Series.GetValueAt(i), 1e-9, "L(1,5)");
            Close(v + 2.5 * s, ind.Values[3].GetValueAt(i), 1e-9, "plot U(2,5)");
        }

        // ------------------------------------------------------------------ 6. Diagnostic / export

        private static void PartialSessionDetected()
        {
            var late = new[] { new SessionDef(Sessions[0].Begin, Sessions[0].End) };
            var trades = MarketGen.Generate(21, late, 21000, 0.25).Where(t => t.Time >= late[0].Begin.AddMinutes(20)).ToList();
            var bars = MarketGen.BuildBars(trades, late, BarsPeriodType.Minute, 1);
            var ind = Driver.Run(new RunConfig(), bars, late);
            Assert(Draw.SimObjects["IlianVwapPro_EnginePanel"].Text.Contains("SESSION INCOMPLÈTE"), "session incomplète non signalée");

            var full = MarketGen.BuildBars(MarketGen.Generate(21, late, 21000, 0.25), late, BarsPeriodType.Minute, 1);
            if (full[0].End - TimeSpan.FromMinutes(1) == late[0].Begin)
            {
                Driver.Run(new RunConfig(), full, late);
                Assert(!Draw.SimObjects["IlianVwapPro_EnginePanel"].Text.Contains("SESSION INCOMPLÈTE"), "faux positif : session complète signalée incomplète");
            }
        }

        private static void PanelContent(List<SimBar> bars)
        {
            RunBars(bars, 1);
            string panel = Draw.SimObjects["IlianVwapPro_EnginePanel"].Text;
            foreach (var expected in new[] { "NQ 12-26", "1 Minute", "BAR-BASED (approximation OHLCV, prix typique HLC/3)", "SIM US Index RTH", "VWAP    : ", " σ", "Écart   : " })
                Assert(panel.Contains(expected), $"« {expected} » absent du panneau :\n{panel}");
            Assert(!panel.Contains(",5 ") && !panel.Contains("NaN"), "formatage dépendant de la culture ou NaN dans le panneau :\n" + panel);
            notes.Add("Panneau moteur (fin de test) :\n      " + panel.Replace("\n", "\n      "));
        }

        private static void CsvExport(List<SimBar> bars, string dir)
        {
            Directory.CreateDirectory(dir);
            foreach (var f in Directory.GetFiles(dir, "*.csv", SearchOption.AllDirectories)) File.Delete(f);
            NinjaTrader.Core.Globals.SimSetUserDataDir(dir);
            var ind = Driver.Run(new RunConfig { ExportCsv = true }, bars, Sessions);
            var files = Directory.GetFiles(Path.Combine(dir, "IlianVwapPro"), "*.csv");
            Assert(files.Length == 1, $"un fichier CSV attendu, {files.Length} trouvé(s)");
            var lines = File.ReadAllLines(files[0]);
            Assert(lines[0].StartsWith("# ILIAN VWAP MR PRO export;mode=BAR;price=Typical;m1=1;m2=2;m3=3;tickSize=0.25"), "en-tête : " + lines[0]);
            Assert(lines[1].StartsWith("time;open;high;low;close;volume;session_start;valid;partial_session;vwap;sigma"), "colonnes : " + lines[1]);
            Assert(lines.Length == 2 + bars.Count - 1, $"{bars.Count - 1} lignes de données attendues (dernière bougie jamais close), {lines.Length - 2} trouvées");
            Assert(lines.Skip(2).All(l => l.Split(';').Length == 19), "nombre de colonnes incorrect");
            var row = lines[2 + 10].Split(';');
            Close(ind.VwapSeries.GetValueAt(10), double.Parse(row[9], CultureInfo.InvariantCulture), 0, "VWAP exportée bougie 10");
            notes.Add("CSV de test écrit : " + files[0]);
        }

        // ------------------------------------------------------------------ Information

        private static void CompareBarVsTick(List<SimBar> bars)
        {
            var barRef = Reference.BarBased(bars, IlianVwapPriceSource.Typical);
            var tickRef = Reference.TickBased(bars);
            var diffs = bars.Select((b, i) => Math.Abs(barRef[i].vwap - tickRef[i].vwap) / 0.25).ToList();
            var sigmaRatio = bars.Select((b, i) => tickRef[i].sigma > 0 ? barRef[i].sigma / tickRef[i].sigma : double.NaN).Where(x => !double.IsNaN(x)).ToList();
            Console.WriteLine($"  Écart |VWAP bar − VWAP tick| : moyen {diffs.Average():0.00} tick, max {diffs.Max():0.00} ticks (données synthétiques).");
            Console.WriteLine($"  Ratio σ bar / σ tick : moyen {sigmaRatio.Average():0.000} (σ Bar-Based ignore la dispersion intrabar).");
            Console.WriteLine("  -> Les deux modes ne sont PAS équivalents ; l'ampleur réelle dépend du marché et se mesure sur NQ/GC (procédure étape 2).");
        }
    }
}
