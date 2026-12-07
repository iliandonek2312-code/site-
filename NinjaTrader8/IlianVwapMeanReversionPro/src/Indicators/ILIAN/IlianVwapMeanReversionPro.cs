// =============================================================================
//  ILIAN VWAP MEAN REVERSION PRO — NinjaTrader 8 indicator
//
//  ÉTAPE 1 / 8 : VWAP ENGINE
//    - VWAP de session pondérée par le volume
//    - Réinitialisation à chaque session du modèle Trading Hours de la série
//    - Écarts-types pondérés par le volume, bandes ±1 / ±2 / ±3 σ
//    - Mode Bar-Based (OHLCV) et mode Tick-Based (transactions, Tick Replay)
//    - Affichage/masquage individuel, couleurs et épaisseurs via "Plots"
//    - Panneau de diagnostic moteur + export CSV de validation
//
//  Aucun ordre n'est envoyé. Aucune donnée future n'est lue : chaque valeur
//  d'une bougie ne dépend que des bougies/transactions ≤ sa fin.
//
//  Les calculs sont dans AddOns\IlianVwapPro\IlianVwapCore.cs (testés hors
//  plateforme). Ce fichier ne fait que relier NinjaTrader au moteur.
//  Compatible C# 5 (compilateur NinjaScript).
// =============================================================================

#region Using declarations
using System;
using System.ComponentModel;
using System.ComponentModel.DataAnnotations;
using System.Globalization;
using System.IO;
using System.Text;
using System.Windows.Media;
using System.Xml.Serialization;
using NinjaTrader.Cbi;
using NinjaTrader.Data;
using NinjaTrader.Gui;
using NinjaTrader.Gui.Chart;
using NinjaTrader.Gui.Tools;
using NinjaTrader.NinjaScript;
using NinjaTrader.NinjaScript.AddOns.IlianVwapPro;
using NinjaTrader.NinjaScript.DrawingTools;
#endregion

namespace NinjaTrader.NinjaScript.Indicators.ILIAN
{
    public class IlianVwapMeanReversionPro : Indicator
    {
        // ------------------------------------------------------------ Plots
        private const int PlotVwap = 0;
        private const int PlotUpper1 = 1;
        private const int PlotUpper2 = 2;
        private const int PlotUpper3 = 3;
        private const int PlotLower1 = 4;
        private const int PlotLower2 = 5;
        private const int PlotLower3 = 6;
        private const int PlotCount = 7;

        private const string PanelTag = "IlianVwapPro_EnginePanel";

        // ------------------------------------------------------------ State
        private VwapEngine engine;
        private SessionIterator sessionIterator;
        private bool effectiveTickMode;
        private string modeLabel = string.Empty;
        private string modeWarning = string.Empty;
        private int lastBarSeen = -1;
        private bool currentBarIsSessionStart;
        private DateTime sessionBegin = DateTime.MinValue;
        private DateTime sessionEnd = DateTime.MinValue;
        private VwapSnapshot currentSnapshot;
        private DateTime lastPanelUpdateUtc = DateTime.MinValue;

        // Séries internes : toujours calculées, indépendamment de l'affichage.
        private Series<double> vwapSeries;
        private Series<double> sigmaSeries;
        private Series<double> upper1Series;
        private Series<double> upper2Series;
        private Series<double> upper3Series;
        private Series<double> lower1Series;
        private Series<double> lower2Series;
        private Series<double> lower3Series;
        private Series<double> sessionVolumeSeries;
        private Series<bool> validSeries;
        private Series<bool> sessionStartSeries;

        // Export CSV
        private StreamWriter csvWriter;
        private string csvPath = string.Empty;
        private bool csvFailed;

        protected override void OnStateChange()
        {
            if (State == State.SetDefaults)
            {
                Description = "ILIAN VWAP Mean Reversion PRO - Étape 1 : moteur VWAP de session, "
                            + "écarts-types pondérés par le volume, modes Bar-Based et Tick-Based. "
                            + "Outil d'analyse : aucun ordre n'est envoyé.";
                Name = "ILIAN VWAP Mean Reversion PRO";
                Calculate = Calculate.OnBarClose;
                IsOverlay = true;
                DisplayInDataBox = true;
                DrawOnPricePanel = true;
                PaintPriceMarkers = true;
                ScaleJustification = ScaleJustification.Right;
                // Le mode Tick-Based a besoin de TOUTES les transactions : pas de suspension.
                IsSuspendedWhileInactive = false;
                BarsRequiredToPlot = 0;
                MaximumBarsLookBack = MaximumBarsLookBack.Infinite;

                VwapMode = IlianVwapMode.BarBased;
                PriceSource = IlianVwapPriceSource.Typical;
                BandMultiplier1 = 1.0;
                BandMultiplier2 = 2.0;
                BandMultiplier3 = 3.0;

                ShowVwap = true;
                ShowUpper1 = true;
                ShowUpper2 = true;
                ShowUpper3 = true;
                ShowLower1 = true;
                ShowLower2 = true;
                ShowLower3 = true;
                HideSessionConnector = true;

                ShowEnginePanel = true;
                PanelPosition = TextPosition.TopLeft;
                PanelFontSize = 11;

                ExportCsv = false;

                // Couleurs / épaisseurs / styles modifiables dans la section "Plots".
                AddPlot(new Stroke(Brushes.Gold, 2), PlotStyle.Line, "VWAP");
                AddPlot(new Stroke(Brushes.LightCoral, DashStyleHelper.Dash, 1), PlotStyle.Line, "Upper 1σ");
                AddPlot(new Stroke(Brushes.IndianRed, 1), PlotStyle.Line, "Upper 2σ");
                AddPlot(new Stroke(Brushes.Red, 2), PlotStyle.Line, "Upper 3σ");
                AddPlot(new Stroke(Brushes.LightGreen, DashStyleHelper.Dash, 1), PlotStyle.Line, "Lower 1σ");
                AddPlot(new Stroke(Brushes.MediumSeaGreen, 1), PlotStyle.Line, "Lower 2σ");
                AddPlot(new Stroke(Brushes.LimeGreen, 2), PlotStyle.Line, "Lower 3σ");
            }
            else if (State == State.DataLoaded)
            {
                vwapSeries = new Series<double>(this, MaximumBarsLookBack.Infinite);
                sigmaSeries = new Series<double>(this, MaximumBarsLookBack.Infinite);
                upper1Series = new Series<double>(this, MaximumBarsLookBack.Infinite);
                upper2Series = new Series<double>(this, MaximumBarsLookBack.Infinite);
                upper3Series = new Series<double>(this, MaximumBarsLookBack.Infinite);
                lower1Series = new Series<double>(this, MaximumBarsLookBack.Infinite);
                lower2Series = new Series<double>(this, MaximumBarsLookBack.Infinite);
                lower3Series = new Series<double>(this, MaximumBarsLookBack.Infinite);
                sessionVolumeSeries = new Series<double>(this, MaximumBarsLookBack.Infinite);
                validSeries = new Series<bool>(this, MaximumBarsLookBack.Infinite);
                sessionStartSeries = new Series<bool>(this, MaximumBarsLookBack.Infinite);

                sessionIterator = new SessionIterator(Bars);
                ResolveEffectiveMode();
                engine = new VwapEngine(effectiveTickMode);
                lastBarSeen = -1;
            }
            else if (State == State.Realtime)
            {
                if (csvWriter != null)
                    csvWriter.Flush();
            }
            else if (State == State.Terminated)
            {
                CloseCsv();
            }
        }

        // Le mode Tick-Based n'est activé que si les conditions d'un calcul transaction
        // par transaction sont réunies sur TOUT l'historique. Sinon : Bar-Based assumé et
        // signalé, jamais de mélange historique Bar-Based / temps réel Tick-Based.
        private void ResolveEffectiveMode()
        {
            effectiveTickMode = false;
            modeWarning = string.Empty;
            string priceLabel = PriceSourceLabel(PriceSource);

            if (VwapMode == IlianVwapMode.TickBased)
            {
                bool timeBased = BarsPeriod.BarsPeriodType == BarsPeriodType.Minute
                              || BarsPeriod.BarsPeriodType == BarsPeriodType.Second;

                if (!Bars.IsTickReplay)
                {
                    modeWarning = "TICK-BASED INDISPONIBLE : Tick Replay désactivé sur la série -> calcul BAR-BASED";
                }
                else if (!timeBased)
                {
                    modeWarning = "TICK-BASED INDISPONIBLE : bougies non temporelles (Minute/Second requis) -> calcul BAR-BASED";
                }
                else
                {
                    effectiveTickMode = true;
                }
            }

            modeLabel = effectiveTickMode
                ? "TICK-BASED (transaction par transaction, Tick Replay)"
                : "BAR-BASED (approximation OHLCV, prix " + priceLabel + ")";
        }

        protected override void OnMarketData(MarketDataEventArgs marketDataUpdate)
        {
            if (!effectiveTickMode || engine == null)
                return;
            if (marketDataUpdate.MarketDataType != MarketDataType.Last)
                return;

            engine.AddTrade(marketDataUpdate.Time, marketDataUpdate.Price, (double)marketDataUpdate.Volume);

            // NinjaTrader appelle OnMarketData APRÈS le OnBarUpdate de la même transaction :
            // sans ce rafraîchissement, la valeur provisoire de la bougie en cours aurait
            // toujours une transaction de retard (OnEachTick / OnPriceChange uniquement ;
            // en OnBarClose, [0] désigne la dernière bougie close, qui ne doit plus bouger).
            if (Calculate != Calculate.OnBarClose && CurrentBar >= 0 && CurrentBar == lastBarSeen)
            {
                currentSnapshot = engine.Evaluate(BarPrice(0), Volume[0]);
                WriteOutputs(currentSnapshot, 0, currentBarIsSessionStart);
            }
        }

        protected override void OnBarUpdate()
        {
            if (BarsInProgress != 0 || engine == null)
                return;

            // 1. Première mise à jour d'une nouvelle bougie : valider la précédente avec
            //    ses valeurs définitives ([1]), puis ouvrir la nouvelle.
            if (CurrentBar != lastBarSeen)
            {
                DateTime previousBarEnd = DateTime.MinValue;

                if (lastBarSeen >= 0 && CurrentBar >= 1)
                {
                    double previousPrice = BarPrice(1);
                    VwapSnapshot finalSnapshot = engine.FinalizeBar(previousPrice, Volume[1], Time[1]);
                    // Valeur DÉFINITIVE de la bougie close. Identique à la dernière valeur
                    // provisoire, sauf volume reçu sans changement de prix (OnPriceChange) ou
                    // transaction tardive : la bougie close reflète alors exactement ce qu'un
                    // rechargement du graphique recalculerait.
                    WriteOutputs(finalSnapshot, 1, sessionStartSeries[1]);
                    WriteCsvRow(1, finalSnapshot);
                    previousBarEnd = Time[1];
                }

                lastBarSeen = CurrentBar;

                bool isNewSession = Bars.IsFirstBarOfSession;
                bool startedBeforeData = false;
                if (isNewSession)
                {
                    // Une seule fois par session (GetNextSession est coûteux).
                    if (sessionIterator.GetNextSession(Time[0], true))
                    {
                        sessionBegin = sessionIterator.ActualSessionBegin;
                        sessionEnd = sessionIterator.ActualSessionEnd;
                    }
                    if (CurrentBar == 0)
                        startedBeforeData = FirstSessionStartedBeforeData();
                }

                engine.BeginBar(isNewSession, true, startedBeforeData, Time[0], previousBarEnd);
                currentBarIsSessionStart = isNewSession;
                sessionStartSeries[0] = isNewSession;
            }

            // 2. Valeur de la bougie en cours (définitive en OnBarClose, provisoire sinon).
            currentSnapshot = engine.Evaluate(BarPrice(0), Volume[0]);
            WriteOutputs(currentSnapshot, 0, currentBarIsSessionStart);

            UpdateEnginePanel();
        }

        // La première session du graphique est incomplète si la première bougie chargée
        // commence après l'ouverture de session (chargement par nombre de bougies).
        // Vérifiable uniquement pour les bougies temporelles.
        private bool FirstSessionStartedBeforeData()
        {
            if (sessionBegin == DateTime.MinValue)
                return false;

            DateTime barStart;
            if (BarsPeriod.BarsPeriodType == BarsPeriodType.Minute)
                barStart = Time[0].AddMinutes(-BarsPeriod.Value);
            else if (BarsPeriod.BarsPeriodType == BarsPeriodType.Second)
                barStart = Time[0].AddSeconds(-BarsPeriod.Value);
            else
                return false;

            return barStart > sessionBegin && Time[0] <= sessionEnd;
        }

        private double BarPrice(int barsAgo)
        {
            return VwapEngine.RepresentativePrice(PriceSource, Open[barsAgo], High[barsAgo], Low[barsAgo], Close[barsAgo]);
        }

        private void WriteOutputs(VwapSnapshot s, int barsAgo, bool isSessionStartBar)
        {
            if (s.IsValid)
            {
                vwapSeries[barsAgo] = s.Vwap;
                sigmaSeries[barsAgo] = s.StdDev;
                upper1Series[barsAgo] = s.Band(BandMultiplier1);
                upper2Series[barsAgo] = s.Band(BandMultiplier2);
                upper3Series[barsAgo] = s.Band(BandMultiplier3);
                lower1Series[barsAgo] = s.Band(-BandMultiplier1);
                lower2Series[barsAgo] = s.Band(-BandMultiplier2);
                lower3Series[barsAgo] = s.Band(-BandMultiplier3);
                sessionVolumeSeries[barsAgo] = s.Volume;
                validSeries[barsAgo] = true;
            }
            else
            {
                vwapSeries.Reset(barsAgo);
                sigmaSeries.Reset(barsAgo);
                upper1Series.Reset(barsAgo);
                upper2Series.Reset(barsAgo);
                upper3Series.Reset(barsAgo);
                lower1Series.Reset(barsAgo);
                lower2Series.Reset(barsAgo);
                lower3Series.Reset(barsAgo);
                sessionVolumeSeries.Reset(barsAgo);
                validSeries[barsAgo] = false;
            }

            // Plots : valeur non renseignée = trou dans la ligne. La première bougie de
            // chaque session n'est pas tracée (option) pour éviter le trait vertical qui
            // relierait la VWAP de la session précédente à la nouvelle.
            bool drawable = s.IsValid && !(HideSessionConnector && isSessionStartBar);

            SetPlot(PlotVwap, barsAgo, drawable && ShowVwap, s.Vwap);
            SetPlot(PlotUpper1, barsAgo, drawable && ShowUpper1, s.Band(BandMultiplier1));
            SetPlot(PlotUpper2, barsAgo, drawable && ShowUpper2, s.Band(BandMultiplier2));
            SetPlot(PlotUpper3, barsAgo, drawable && ShowUpper3, s.Band(BandMultiplier3));
            SetPlot(PlotLower1, barsAgo, drawable && ShowLower1, s.Band(-BandMultiplier1));
            SetPlot(PlotLower2, barsAgo, drawable && ShowLower2, s.Band(-BandMultiplier2));
            SetPlot(PlotLower3, barsAgo, drawable && ShowLower3, s.Band(-BandMultiplier3));
        }

        private void SetPlot(int plotIndex, int barsAgo, bool visible, double value)
        {
            if (visible)
                Values[plotIndex][barsAgo] = value;
            else
                Values[plotIndex].Reset(barsAgo);
        }

        // ------------------------------------------------------------ Panel

        private void UpdateEnginePanel()
        {
            if (!ShowEnginePanel)
                return;

            // Historique : seules les dernières bougies comptent pour l'affichage.
            if (State == State.Historical && CurrentBar < Count - 2)
                return;

            // Temps réel : au plus 4 rafraîchissements par seconde.
            if (State == State.Realtime)
            {
                DateTime now = DateTime.UtcNow;
                if ((now - lastPanelUpdateUtc).TotalMilliseconds < 250)
                    return;
                lastPanelUpdateUtc = now;
            }

            Draw.TextFixed(this, PanelTag, BuildPanelText(), PanelPosition,
                Brushes.Gainsboro, new SimpleFont("Consolas", PanelFontSize),
                Brushes.DimGray, Brushes.Black, 85);
        }

        private string BuildPanelText()
        {
            CultureInfo ci = CultureInfo.InvariantCulture;
            StringBuilder sb = new StringBuilder();

            sb.Append("ILIAN VWAP MR PRO  |  Moteur VWAP (étape 1)\n");
            sb.Append(Instrument.FullName).Append("  |  ").Append(BarsPeriod.ToString()).Append('\n');
            sb.Append("Mode    : ").Append(modeLabel).Append('\n');
            if (modeWarning.Length > 0)
                sb.Append("!! ").Append(modeWarning).Append('\n');

            string thName = Bars.TradingHours != null ? Bars.TradingHours.Name : "?";
            sb.Append("Session : ").Append(thName);
            if (sessionBegin != DateTime.MinValue)
                sb.Append("  (début ").Append(sessionBegin.ToString("dd/MM HH:mm", ci)).Append(')');
            sb.Append('\n');

            if (!currentSnapshot.IsValid)
            {
                sb.Append("VWAP    : indisponible (pas de volume dans la session)");
                return sb.ToString();
            }

            double price = Close[0];
            double dist = price - currentSnapshot.Vwap;
            double distTicks = TickSize > 0 ? dist / TickSize : double.NaN;
            double devSigma = currentSnapshot.DeviationInSigma(price);

            sb.Append("VWAP    : ").Append(Instrument.MasterInstrument.FormatPrice(currentSnapshot.Vwap))
              .Append("   σ : ").Append(currentSnapshot.StdDev.ToString("0.00", ci)).Append('\n');
            sb.Append("Écart   : ")
              .Append(double.IsNaN(devSigma) ? "n/a (σ = 0)" : devSigma.ToString("+0.00;-0.00", ci) + " σ")
              .Append("   ").Append(dist.ToString("+0.00;-0.00", ci)).Append(" pts / ")
              .Append(double.IsNaN(distTicks) ? "?" : distTicks.ToString("+0;-0", ci)).Append(" ticks\n");
            sb.Append("Volume  : ").Append(currentSnapshot.Volume.ToString("#,0", ci))
              .Append("   Obs : ").Append(currentSnapshot.Observations.ToString(ci))
              .Append(effectiveTickMode ? " transactions" : " bougies")
              .Append("   Bougies session : ").Append(engine.BarsInSession.ToString(ci)).Append('\n');

            if (effectiveTickMode)
            {
                double cov = engine.TickVolumeCoverage;
                sb.Append("Contrôle: vol. transactions / vol. bougies (session) = ")
                  .Append(double.IsNaN(cov) ? "n/a" : (cov * 100.0).ToString("0.00", ci) + " %").Append('\n');
                sb.Append("          bougies en écart : ").Append(engine.MismatchedBars.ToString(ci))
                  .Append(" / ").Append(engine.CheckedBars.ToString(ci))
                  .Append("   transactions tardives : ").Append(engine.LateTrades.ToString(ci)).Append('\n');
            }

            if (currentSnapshot.PartialSession)
                sb.Append("!! SESSION INCOMPLÈTE : données chargées après l'ouverture -> VWAP non fiable\n");

            if (State == State.Realtime && Calculate != Calculate.OnBarClose)
                sb.Append("Bougie en cours : valeur PROVISOIRE (définitive à la clôture)\n");

            if (ExportCsv)
                sb.Append(csvFailed ? "CSV : ERREUR d'écriture (voir fenêtre Output)" : "CSV : " + csvPath);

            return sb.ToString().TrimEnd('\n');
        }

        private static string PriceSourceLabel(IlianVwapPriceSource source)
        {
            switch (source)
            {
                case IlianVwapPriceSource.OHLC4: return "OHLC/4";
                case IlianVwapPriceSource.HL2: return "HL/2";
                case IlianVwapPriceSource.Close: return "clôture";
                default: return "typique HLC/3";
            }
        }

        // ------------------------------------------------------------ CSV

        private void WriteCsvRow(int barsAgo, VwapSnapshot s)
        {
            if (!ExportCsv || csvFailed)
                return;

            try
            {
                if (csvWriter == null)
                    OpenCsv();

                CultureInfo ci = CultureInfo.InvariantCulture;
                StringBuilder sb = new StringBuilder(256);
                sb.Append(Time[barsAgo].ToString("yyyy-MM-dd HH:mm:ss.fff", ci)).Append(';')
                  .Append(Open[barsAgo].ToString("R", ci)).Append(';')
                  .Append(High[barsAgo].ToString("R", ci)).Append(';')
                  .Append(Low[barsAgo].ToString("R", ci)).Append(';')
                  .Append(Close[barsAgo].ToString("R", ci)).Append(';')
                  .Append(Volume[barsAgo].ToString("R", ci)).Append(';')
                  .Append(sessionStartSeries[barsAgo] ? '1' : '0').Append(';')
                  .Append(s.IsValid ? '1' : '0').Append(';')
                  .Append(s.PartialSession ? '1' : '0').Append(';');

                if (s.IsValid)
                {
                    sb.Append(s.Vwap.ToString("R", ci)).Append(';')
                      .Append(s.StdDev.ToString("R", ci)).Append(';')
                      .Append(s.Band(BandMultiplier1).ToString("R", ci)).Append(';')
                      .Append(s.Band(BandMultiplier2).ToString("R", ci)).Append(';')
                      .Append(s.Band(BandMultiplier3).ToString("R", ci)).Append(';')
                      .Append(s.Band(-BandMultiplier1).ToString("R", ci)).Append(';')
                      .Append(s.Band(-BandMultiplier2).ToString("R", ci)).Append(';')
                      .Append(s.Band(-BandMultiplier3).ToString("R", ci)).Append(';')
                      .Append(s.Volume.ToString("R", ci)).Append(';')
                      .Append(s.Observations.ToString(ci));
                }
                else
                {
                    sb.Append(";;;;;;;;;");
                }

                csvWriter.WriteLine(sb.ToString());
            }
            catch (Exception ex)
            {
                csvFailed = true;
                CloseCsv();
                Print("ILIAN VWAP PRO - export CSV désactivé : " + ex.Message);
            }
        }

        private void OpenCsv()
        {
            string folder = Path.Combine(NinjaTrader.Core.Globals.UserDataDir, "IlianVwapPro");
            Directory.CreateDirectory(folder);

            string raw = Instrument.FullName + "_" + BarsPeriod.ToString() + "_"
                       + (effectiveTickMode ? "TICK" : "BAR-" + PriceSource.ToString()) + "_"
                       + DateTime.Now.ToString("yyyyMMdd_HHmmss", CultureInfo.InvariantCulture);
            foreach (char c in Path.GetInvalidFileNameChars())
                raw = raw.Replace(c, '-');
            raw = raw.Replace(' ', '_');

            csvPath = Path.Combine(folder, raw + ".csv");
            csvWriter = new StreamWriter(csvPath, false, new UTF8Encoding(false));
            csvWriter.WriteLine("# ILIAN VWAP MR PRO export;mode=" + (effectiveTickMode ? "TICK" : "BAR")
                + ";price=" + PriceSource.ToString()
                + ";m1=" + BandMultiplier1.ToString("R", CultureInfo.InvariantCulture)
                + ";m2=" + BandMultiplier2.ToString("R", CultureInfo.InvariantCulture)
                + ";m3=" + BandMultiplier3.ToString("R", CultureInfo.InvariantCulture)
                + ";tickSize=" + TickSize.ToString("R", CultureInfo.InvariantCulture)
                + ";session=" + (Bars.TradingHours != null ? Bars.TradingHours.Name : "?"));
            csvWriter.WriteLine("time;open;high;low;close;volume;session_start;valid;partial_session;"
                + "vwap;sigma;upper1;upper2;upper3;lower1;lower2;lower3;session_volume;observations");
        }

        private void CloseCsv()
        {
            if (csvWriter == null)
                return;
            try
            {
                csvWriter.Flush();
                csvWriter.Dispose();
            }
            catch (Exception)
            {
                // Fermeture best-effort : rien d'autre à faire à la destruction de l'indicateur.
            }
            csvWriter = null;
        }

        #region Public outputs (pour les modules suivants et les stratégies)

        [Browsable(false)]
        [XmlIgnore]
        public Series<double> VwapSeries
        {
            get { Update(); return vwapSeries; }
        }

        [Browsable(false)]
        [XmlIgnore]
        public Series<double> SigmaSeries
        {
            get { Update(); return sigmaSeries; }
        }

        [Browsable(false)]
        [XmlIgnore]
        public Series<double> Upper1Series
        {
            get { Update(); return upper1Series; }
        }

        [Browsable(false)]
        [XmlIgnore]
        public Series<double> Upper2Series
        {
            get { Update(); return upper2Series; }
        }

        [Browsable(false)]
        [XmlIgnore]
        public Series<double> Upper3Series
        {
            get { Update(); return upper3Series; }
        }

        [Browsable(false)]
        [XmlIgnore]
        public Series<double> Lower1Series
        {
            get { Update(); return lower1Series; }
        }

        [Browsable(false)]
        [XmlIgnore]
        public Series<double> Lower2Series
        {
            get { Update(); return lower2Series; }
        }

        [Browsable(false)]
        [XmlIgnore]
        public Series<double> Lower3Series
        {
            get { Update(); return lower3Series; }
        }

        [Browsable(false)]
        [XmlIgnore]
        public Series<double> SessionVolumeSeries
        {
            get { Update(); return sessionVolumeSeries; }
        }

        /// <summary>Vrai si VWAP/σ sont définis sur la bougie (en session, volume > 0).</summary>
        [Browsable(false)]
        [XmlIgnore]
        public Series<bool> ValidSeries
        {
            get { Update(); return validSeries; }
        }

        [Browsable(false)]
        [XmlIgnore]
        public bool IsTickModeEffective
        {
            get { return effectiveTickMode; }
        }

        #endregion

        #region Properties

        [NinjaScriptProperty]
        [Display(Name = "Mode de calcul", Order = 1, GroupName = "1. Moteur VWAP",
            Description = "Bar-Based : approximation à partir des bougies (OHLCV). "
                        + "Tick-Based : transaction par transaction, exige Tick Replay et des bougies Minute/Second.")]
        public IlianVwapMode VwapMode { get; set; }

        [NinjaScriptProperty]
        [Display(Name = "Prix représentatif (Bar-Based)", Order = 2, GroupName = "1. Moteur VWAP",
            Description = "Prix d'une bougie pondéré par son volume en mode Bar-Based. Ignoré en Tick-Based.")]
        public IlianVwapPriceSource PriceSource { get; set; }

        [NinjaScriptProperty]
        [Range(0.1, 10.0)]
        [Display(Name = "Multiplicateur bande 1 (σ)", Order = 1, GroupName = "2. Bandes")]
        public double BandMultiplier1 { get; set; }

        [NinjaScriptProperty]
        [Range(0.1, 10.0)]
        [Display(Name = "Multiplicateur bande 2 (σ)", Order = 2, GroupName = "2. Bandes")]
        public double BandMultiplier2 { get; set; }

        [NinjaScriptProperty]
        [Range(0.1, 10.0)]
        [Display(Name = "Multiplicateur bande 3 (σ)", Order = 3, GroupName = "2. Bandes")]
        public double BandMultiplier3 { get; set; }

        [Display(Name = "Afficher VWAP", Order = 10, GroupName = "2. Bandes")]
        public bool ShowVwap { get; set; }

        [Display(Name = "Afficher +1σ", Order = 11, GroupName = "2. Bandes")]
        public bool ShowUpper1 { get; set; }

        [Display(Name = "Afficher +2σ", Order = 12, GroupName = "2. Bandes")]
        public bool ShowUpper2 { get; set; }

        [Display(Name = "Afficher +3σ", Order = 13, GroupName = "2. Bandes")]
        public bool ShowUpper3 { get; set; }

        [Display(Name = "Afficher -1σ", Order = 14, GroupName = "2. Bandes")]
        public bool ShowLower1 { get; set; }

        [Display(Name = "Afficher -2σ", Order = 15, GroupName = "2. Bandes")]
        public bool ShowLower2 { get; set; }

        [Display(Name = "Afficher -3σ", Order = 16, GroupName = "2. Bandes")]
        public bool ShowLower3 { get; set; }

        [Display(Name = "Couper la ligne entre sessions", Order = 17, GroupName = "2. Bandes",
            Description = "N'affiche pas la première bougie de chaque session pour éviter un trait vertical entre deux sessions. Le calcul n'est pas modifié.")]
        public bool HideSessionConnector { get; set; }

        [Display(Name = "Afficher le panneau moteur", Order = 1, GroupName = "3. Panneau moteur")]
        public bool ShowEnginePanel { get; set; }

        [Display(Name = "Position du panneau", Order = 2, GroupName = "3. Panneau moteur")]
        public TextPosition PanelPosition { get; set; }

        [Range(7, 24)]
        [Display(Name = "Taille du texte", Order = 3, GroupName = "3. Panneau moteur")]
        public int PanelFontSize { get; set; }

        [Display(Name = "Exporter un CSV de validation", Order = 1, GroupName = "4. Validation",
            Description = "Écrit chaque bougie close (OHLCV, VWAP, σ, bandes) dans Documents\\NinjaTrader 8\\IlianVwapPro\\ pour vérification indépendante.")]
        public bool ExportCsv { get; set; }

        #endregion
    }
}

#region NinjaScript generated code. Neither change nor remove.

namespace NinjaTrader.NinjaScript.Indicators
{
	public partial class Indicator : NinjaTrader.Gui.NinjaScript.IndicatorRenderBase
	{
		private ILIAN.IlianVwapMeanReversionPro[] cacheIlianVwapMeanReversionPro;
		public ILIAN.IlianVwapMeanReversionPro IlianVwapMeanReversionPro(IlianVwapMode vwapMode, IlianVwapPriceSource priceSource, double bandMultiplier1, double bandMultiplier2, double bandMultiplier3)
		{
			return IlianVwapMeanReversionPro(Input, vwapMode, priceSource, bandMultiplier1, bandMultiplier2, bandMultiplier3);
		}

		public ILIAN.IlianVwapMeanReversionPro IlianVwapMeanReversionPro(ISeries<double> input, IlianVwapMode vwapMode, IlianVwapPriceSource priceSource, double bandMultiplier1, double bandMultiplier2, double bandMultiplier3)
		{
			if (cacheIlianVwapMeanReversionPro != null)
				for (int idx = 0; idx < cacheIlianVwapMeanReversionPro.Length; idx++)
					if (cacheIlianVwapMeanReversionPro[idx] != null && cacheIlianVwapMeanReversionPro[idx].VwapMode == vwapMode && cacheIlianVwapMeanReversionPro[idx].PriceSource == priceSource && cacheIlianVwapMeanReversionPro[idx].BandMultiplier1 == bandMultiplier1 && cacheIlianVwapMeanReversionPro[idx].BandMultiplier2 == bandMultiplier2 && cacheIlianVwapMeanReversionPro[idx].BandMultiplier3 == bandMultiplier3 && cacheIlianVwapMeanReversionPro[idx].EqualsInput(input))
						return cacheIlianVwapMeanReversionPro[idx];
			return CacheIndicator<ILIAN.IlianVwapMeanReversionPro>(new ILIAN.IlianVwapMeanReversionPro(){ VwapMode = vwapMode, PriceSource = priceSource, BandMultiplier1 = bandMultiplier1, BandMultiplier2 = bandMultiplier2, BandMultiplier3 = bandMultiplier3 }, input, ref cacheIlianVwapMeanReversionPro);
		}
	}
}

namespace NinjaTrader.NinjaScript.MarketAnalyzerColumns
{
	public partial class MarketAnalyzerColumn : MarketAnalyzerColumnBase
	{
		public Indicators.ILIAN.IlianVwapMeanReversionPro IlianVwapMeanReversionPro(IlianVwapMode vwapMode, IlianVwapPriceSource priceSource, double bandMultiplier1, double bandMultiplier2, double bandMultiplier3)
		{
			return indicator.IlianVwapMeanReversionPro(Input, vwapMode, priceSource, bandMultiplier1, bandMultiplier2, bandMultiplier3);
		}

		public Indicators.ILIAN.IlianVwapMeanReversionPro IlianVwapMeanReversionPro(ISeries<double> input , IlianVwapMode vwapMode, IlianVwapPriceSource priceSource, double bandMultiplier1, double bandMultiplier2, double bandMultiplier3)
		{
			return indicator.IlianVwapMeanReversionPro(input, vwapMode, priceSource, bandMultiplier1, bandMultiplier2, bandMultiplier3);
		}
	}
}

namespace NinjaTrader.NinjaScript.Strategies
{
	public partial class Strategy : NinjaTrader.Gui.NinjaScript.StrategyRenderBase
	{
		public Indicators.ILIAN.IlianVwapMeanReversionPro IlianVwapMeanReversionPro(IlianVwapMode vwapMode, IlianVwapPriceSource priceSource, double bandMultiplier1, double bandMultiplier2, double bandMultiplier3)
		{
			return indicator.IlianVwapMeanReversionPro(Input, vwapMode, priceSource, bandMultiplier1, bandMultiplier2, bandMultiplier3);
		}

		public Indicators.ILIAN.IlianVwapMeanReversionPro IlianVwapMeanReversionPro(ISeries<double> input , IlianVwapMode vwapMode, IlianVwapPriceSource priceSource, double bandMultiplier1, double bandMultiplier2, double bandMultiplier3)
		{
			return indicator.IlianVwapMeanReversionPro(input, vwapMode, priceSource, bandMultiplier1, bandMultiplier2, bandMultiplier3);
		}
	}
}

#endregion
