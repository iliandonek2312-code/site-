// =============================================================================
//  MAQUETTE (STUB) DE L'API NINJATRADER 8 — usage TEST UNIQUEMENT
//
//  Ce fichier N'EST PAS NinjaTrader. Il reproduit la surface d'API utilisée par
//  l'indicateur, avec les signatures relevées dans le Help Guide NinjaTrader 8
//  (static.ninjatrader.com/support/helpGuides/nt8/), afin de :
//    1. compiler l'indicateur hors plateforme en C# 5 (détection d'erreurs de
//       syntaxe, de typage et de cohérence interne) ;
//    2. rejouer des scénarios (OnBarClose / OnEachTick / OnPriceChange,
//       Tick Replay) pour tester l'absence de repaint.
//  Les membres préfixés "Sim" n'existent pas dans NinjaTrader : ce sont les
//  points d'entrée du simulateur de test.
//
//  La compilation finale DOIT être faite dans NinjaTrader 8 (NinjaScript
//  Editor, F5) : seule elle valide les vraies signatures de la plateforme.
//  NE PAS copier ce fichier dans NinjaTrader.
// =============================================================================

using System;
using System.Collections.Generic;
using System.Windows.Media;

namespace NinjaTrader.Core
{
    public static class Globals
    {
        private static string userDataDir = System.IO.Path.GetTempPath();
        public static string UserDataDir { get { return userDataDir; } }
        public static void SimSetUserDataDir(string dir) { userDataDir = dir; }
    }
}

namespace NinjaTrader.Cbi
{
    public enum LogLevel { Alert, Error, Information, Warning }

    public class MasterInstrument
    {
        public string Name { get; set; }
        public double TickSize { get; set; }

        public string FormatPrice(double price, bool round = true)
        {
            double p = price;
            if (round && TickSize > 0)
                p = Math.Round(price / TickSize) * TickSize;
            return p.ToString("0.00", System.Globalization.CultureInfo.InvariantCulture);
        }
    }

    public class Instrument
    {
        public string FullName { get; set; }
        public MasterInstrument MasterInstrument { get; set; }
    }
}

namespace NinjaTrader.Gui
{
    public enum PlotStyle { Bar, Block, Cross, Dot, Hash, HLine, Line, PriceBox, Square, TriangleDown, TriangleLeft, TriangleRight, TriangleUp }

    public enum DashStyleHelper { Dash, DashDot, DashDotDot, Dot, Solid }

    // Help Guide : Stroke(Stroke), Stroke(Brush), Stroke(Brush, float), Stroke(Brush, DashStyleHelper, float)
    public class Stroke
    {
        public Stroke(Stroke stroke) { Brush = stroke.Brush; DashStyleHelper = stroke.DashStyleHelper; Width = stroke.Width; }
        public Stroke(Brush brush) : this(brush, DashStyleHelper.Solid, 1f) { }
        public Stroke(Brush brush, float width) : this(brush, DashStyleHelper.Solid, width) { }
        public Stroke(Brush brush, DashStyleHelper dashStyleHelper, float width)
        {
            Brush = brush;
            DashStyleHelper = dashStyleHelper;
            Width = width;
        }

        public Brush Brush { get; set; }
        public DashStyleHelper DashStyleHelper { get; set; }
        public float Width { get; set; }
    }

    public class Plot : Stroke
    {
        public Plot(Stroke stroke, PlotStyle plotStyle, string name) : base(stroke)
        {
            PlotStyle = plotStyle;
            Name = name;
        }

        public PlotStyle PlotStyle { get; set; }
        public string Name { get; set; }
    }
}

namespace NinjaTrader.Gui.Chart
{
    public enum ScaleJustification { Left, Right, Overlay }
}

namespace NinjaTrader.Gui.Tools
{
    // Help Guide : SimpleFont(), SimpleFont(string familyName, int size)
    public class SimpleFont
    {
        public SimpleFont() : this("Arial", 12) { }
        public SimpleFont(string familyName, int size) { FamilyName = familyName; Size = size; }
        public string FamilyName { get; private set; }
        public double Size { get; set; }
        public bool Bold { get; set; }
    }
}

namespace NinjaTrader.Data
{
    public enum BarsPeriodType { Tick = 0, Volume = 1, Range = 2, Second = 3, Minute = 4, Day = 5, Week = 6, Month = 7, Year = 8, HeikenAshi = 9, Kagi = 10, Renko = 11, PointAndFigure = 12, LineBreak = 13, Volumetric = 14 }

    public enum MarketDataType { Ask, Bid, DailyHigh, DailyLow, DailyVolume, Last, LastClose, Opening, OpenInterest, Settlement }

    public class BarsPeriod
    {
        public BarsPeriodType BarsPeriodType { get; set; }
        public int Value { get; set; }
        public override string ToString() { return Value + " " + BarsPeriodType; }
    }

    public class TradingHours
    {
        private static readonly Dictionary<string, TradingHours> templates = new Dictionary<string, TradingHours>();
        public string Name { get; set; }

        // Help Guide : TradingHours.Get(string name)
        public static TradingHours Get(string name)
        {
            TradingHours th;
            return templates.TryGetValue(name, out th) ? th : null;
        }

        public static void SimRegister(TradingHours th) { templates[th.Name] = th; }
    }

    public class MarketDataEventArgs : EventArgs
    {
        public MarketDataType MarketDataType { get; set; }
        public double Price { get; set; }
        public long Volume { get; set; }
        public DateTime Time { get; set; }
        public double Bid { get; set; }
        public double Ask { get; set; }
        public NinjaTrader.Cbi.Instrument Instrument { get; set; }
    }

    public class Bars
    {
        private readonly NinjaTrader.NinjaScript.NinjaScriptBase owner;
        internal readonly List<bool> SimFirstBarOfSession = new List<bool>();
        internal readonly List<KeyValuePair<DateTime, DateTime>> SimSessions = new List<KeyValuePair<DateTime, DateTime>>();

        public Bars(NinjaTrader.NinjaScript.NinjaScriptBase owner) { this.owner = owner; }

        public bool IsTickReplay { get; set; }
        public TradingHours TradingHours { get; set; }

        // Help Guide : Bars.IsFirstBarOfSession — toujours vrai sur la première bougie traitée.
        public bool IsFirstBarOfSession
        {
            get
            {
                int i = owner.CurrentBar;
                if (i == 0) return true;
                return i >= 0 && i < SimFirstBarOfSession.Count && SimFirstBarOfSession[i];
            }
        }

        public bool IsFirstBarOfSessionByIndex(int index)
        {
            return index == 0 || (index >= 0 && index < SimFirstBarOfSession.Count && SimFirstBarOfSession[index]);
        }

        public void SimAddSession(DateTime begin, DateTime end) { SimSessions.Add(new KeyValuePair<DateTime, DateTime>(begin, end)); }
        public void SimAppendBarFlag(bool firstOfSession) { SimFirstBarOfSession.Add(firstOfSession); }
    }

    // Help Guide : seul constructeur documenté = SessionIterator(Bars bars).
    public class SessionIterator
    {
        private readonly Bars bars;
        public SessionIterator(Bars bars) { this.bars = bars; }

        public DateTime ActualSessionBegin { get; private set; }
        public DateTime ActualSessionEnd { get; private set; }

        // Help Guide : GetNextSession(DateTime timeLocal, bool includesEndTimeStamp)
        public bool GetNextSession(DateTime timeLocal, bool includesEndTimeStamp)
        {
            foreach (KeyValuePair<DateTime, DateTime> s in bars.SimSessions)
            {
                bool afterBegin = includesEndTimeStamp ? timeLocal > s.Key : timeLocal >= s.Key;
                bool beforeEnd = includesEndTimeStamp ? timeLocal <= s.Value : timeLocal < s.Value;
                if ((afterBegin && beforeEnd) || timeLocal <= s.Key)
                {
                    ActualSessionBegin = s.Key;
                    ActualSessionEnd = s.Value;
                    return true;
                }
            }
            return false;
        }

        // Help Guide : IsInSession(DateTime timeLocal, bool includesEndTimeStamp, bool isIntraDay)
        public bool IsInSession(DateTime timeLocal, bool includesEndTimeStamp, bool isIntraDay)
        {
            foreach (KeyValuePair<DateTime, DateTime> s in bars.SimSessions)
            {
                bool afterBegin = includesEndTimeStamp ? timeLocal > s.Key : timeLocal >= s.Key;
                bool beforeEnd = includesEndTimeStamp ? timeLocal <= s.Value : timeLocal < s.Value;
                if (afterBegin && beforeEnd) return true;
            }
            return false;
        }

        // Help Guide : IsNewSession(DateTime time, bool includesEndTimeStamp)
        public bool IsNewSession(DateTime time, bool includesEndTimeStamp)
        {
            return includesEndTimeStamp ? time > ActualSessionEnd : time >= ActualSessionEnd;
        }
    }
}

namespace NinjaTrader.NinjaScript
{
    public enum State { SetDefaults, Configure, Active, DataLoaded, Historical, Transition, Realtime, Terminated, Finalized, Undefined }

    public enum Calculate { OnBarClose, OnEachTick, OnPriceChange }

    public enum MaximumBarsLookBack { TwoHundredFiftySix, Infinite }

    [AttributeUsage(AttributeTargets.Property)]
    public sealed class NinjaScriptPropertyAttribute : Attribute { }

    public interface ISeries<T>
    {
        T this[int barsAgo] { get; }
        int Count { get; }
        bool IsValidDataPoint(int barsAgo);
        T GetValueAt(int barIndex);
    }

    // Help Guide : Series<T>(NinjaScriptBase), Series<T>(NinjaScriptBase, MaximumBarsLookBack),
    // Reset(), Reset(int barsAgo), écriture possible sur barsAgo > 0.
    public class Series<T> : ISeries<T>
    {
        private readonly NinjaScriptBase owner;
        private readonly List<T> values = new List<T>();
        private readonly List<bool> valid = new List<bool>();

        public Series(NinjaScriptBase ninjaScriptBase) : this(ninjaScriptBase, MaximumBarsLookBack.TwoHundredFiftySix) { }

        public Series(NinjaScriptBase ninjaScriptBase, MaximumBarsLookBack maximumBarsLookBack)
        {
            owner = ninjaScriptBase;
        }

        private int IndexOf(int barsAgo)
        {
            int idx = owner.CurrentBar - barsAgo;
            if (idx < 0)
                throw new ArgumentOutOfRangeException("barsAgo", "barsAgo " + barsAgo + " invalide sur la bougie " + owner.CurrentBar);
            while (values.Count <= idx)
            {
                values.Add(default(T));
                valid.Add(false);
            }
            return idx;
        }

        public T this[int barsAgo]
        {
            get { return values[IndexOf(barsAgo)]; }
            set
            {
                int idx = IndexOf(barsAgo);
                values[idx] = value;
                valid[idx] = true;
            }
        }

        public int Count { get { return owner.CurrentBar + 1; } }

        public bool IsValidDataPoint(int barsAgo) { return valid[IndexOf(barsAgo)]; }

        public T GetValueAt(int barIndex)
        {
            if (barIndex >= values.Count) return default(T);
            return values[barIndex];
        }

        public bool SimIsValidAt(int barIndex) { return barIndex < valid.Count && valid[barIndex]; }

        public void Reset() { Reset(0); }

        public void Reset(int barsAgo)
        {
            int idx = IndexOf(barsAgo);
            values[idx] = default(T);
            valid[idx] = false;
        }
    }

    // Séries de prix alimentées par le simulateur (indexées en barsAgo).
    public class SimPriceSeries<T> : ISeries<T>
    {
        private readonly NinjaScriptBase owner;
        internal readonly List<T> Data = new List<T>();
        public SimPriceSeries(NinjaScriptBase owner) { this.owner = owner; }
        public T this[int barsAgo] { get { return Data[owner.CurrentBar - barsAgo]; } }
        public int Count { get { return Data.Count; } }
        public bool IsValidDataPoint(int barsAgo) { return true; }
        public T GetValueAt(int barIndex) { return Data[barIndex]; }
    }

    public abstract class NinjaScriptBase
    {
        protected NinjaScriptBase()
        {
            Open = new SimPriceSeries<double>(this);
            High = new SimPriceSeries<double>(this);
            Low = new SimPriceSeries<double>(this);
            Close = new SimPriceSeries<double>(this);
            Volume = new SimPriceSeries<double>(this);
            Time = new SimPriceSeries<DateTime>(this);
            CurrentBar = -1;
        }

        public string Name { get; set; }
        public string Description { get; set; }
        public Calculate Calculate { get; set; }
        public State State { get; private set; }
        public int CurrentBar { get; private set; }
        public int BarsInProgress { get; private set; }
        public int Count { get; private set; }
        public MaximumBarsLookBack MaximumBarsLookBack { get; set; }
        public NinjaTrader.Data.Bars Bars { get; private set; }
        public NinjaTrader.Data.BarsPeriod BarsPeriod { get; private set; }
        public NinjaTrader.Cbi.Instrument Instrument { get; private set; }
        public double TickSize { get { return Instrument != null && Instrument.MasterInstrument != null ? Instrument.MasterInstrument.TickSize : 0; } }
        public bool IsFirstTickOfBar { get; private set; }

        public SimPriceSeries<double> Open { get; private set; }
        public SimPriceSeries<double> High { get; private set; }
        public SimPriceSeries<double> Low { get; private set; }
        public SimPriceSeries<double> Close { get; private set; }
        public SimPriceSeries<double> Volume { get; private set; }
        public SimPriceSeries<DateTime> Time { get; private set; }
        public ISeries<double> Input { get { return Close; } }

        protected virtual void OnStateChange() { }
        protected virtual void OnBarUpdate() { }
        protected virtual void OnMarketData(NinjaTrader.Data.MarketDataEventArgs marketDataUpdate) { }

        public static readonly List<string> SimOutput = new List<string>();
        public void Print(object value) { SimOutput.Add(value == null ? "null" : value.ToString()); }
        public void Log(string message, NinjaTrader.Cbi.LogLevel logLevel) { SimOutput.Add("[LOG " + logLevel + "] " + message); }
        public void Update() { }

        // ---- Points d'entrée du simulateur (n'existent pas dans NinjaTrader) ----
        public void SimConfigure(NinjaTrader.Cbi.Instrument instrument, NinjaTrader.Data.BarsPeriod period, bool tickReplay, string tradingHoursName)
        {
            Instrument = instrument;
            BarsPeriod = period;
            Bars = new NinjaTrader.Data.Bars(this);
            Bars.IsTickReplay = tickReplay;
            Bars.TradingHours = new NinjaTrader.Data.TradingHours { Name = tradingHoursName };
        }

        public void SimSetState(State state) { State = state; OnStateChange(); }
        public void SimSetCount(int count) { Count = count; }

        public void SimAppendBar(DateTime endTime, double open, double high, double low, double close, double volume, bool firstOfSession)
        {
            Time.Data.Add(endTime);
            Open.Data.Add(open);
            High.Data.Add(high);
            Low.Data.Add(low);
            Close.Data.Add(close);
            Volume.Data.Add(volume);
            Bars.SimAppendBarFlag(firstOfSession);
            Count = Time.Data.Count;
        }

        public void SimUpdateLastBar(double high, double low, double close, double volume)
        {
            int i = Time.Data.Count - 1;
            High.Data[i] = high;
            Low.Data[i] = low;
            Close.Data[i] = close;
            Volume.Data[i] = volume;
        }

        public void SimBarUpdate(int currentBar, bool isFirstTickOfBar)
        {
            CurrentBar = currentBar;
            BarsInProgress = 0;
            IsFirstTickOfBar = isFirstTickOfBar;
            OnBarUpdate();
        }

        public void SimMarketData(NinjaTrader.Data.MarketDataEventArgs e) { OnMarketData(e); }
    }

    public abstract class IndicatorBase : NinjaScriptBase
    {
        private readonly List<NinjaTrader.Gui.Plot> plots = new List<NinjaTrader.Gui.Plot>();
        private readonly List<Series<double>> values = new List<Series<double>>();

        public bool IsOverlay { get; set; }
        public bool DisplayInDataBox { get; set; }
        public bool DrawOnPricePanel { get; set; }
        public bool PaintPriceMarkers { get; set; }
        public NinjaTrader.Gui.Chart.ScaleJustification ScaleJustification { get; set; }
        public bool IsSuspendedWhileInactive { get; set; }
        public int BarsRequiredToPlot { get; set; }

        public NinjaTrader.Gui.Plot[] Plots { get { return plots.ToArray(); } }
        public Series<double>[] Values { get { return values.ToArray(); } }
        public Series<double> Value { get { return values[0]; } }

        // Help Guide : AddPlot(Brush brush, string name), AddPlot(Stroke stroke, PlotStyle plotStyle, string name)
        public void AddPlot(Brush brush, string name)
        {
            AddPlot(new NinjaTrader.Gui.Stroke(brush), NinjaTrader.Gui.PlotStyle.Line, name);
        }

        public void AddPlot(NinjaTrader.Gui.Stroke stroke, NinjaTrader.Gui.PlotStyle plotStyle, string name)
        {
            plots.Add(new NinjaTrader.Gui.Plot(stroke, plotStyle, name));
            values.Add(new Series<double>(this, MaximumBarsLookBack.Infinite));
        }

        public bool EqualsInput(ISeries<double> input) { return ReferenceEquals(input, Input); }
    }

    public abstract class MarketAnalyzerColumnBase : NinjaScriptBase { }
}

namespace NinjaTrader.Gui.NinjaScript
{
    public abstract class IndicatorRenderBase : NinjaTrader.NinjaScript.IndicatorBase
    {
        protected T CacheIndicator<T>(T indicator, NinjaTrader.NinjaScript.ISeries<double> input, ref T[] cache)
            where T : IndicatorRenderBase
        {
            List<T> list = cache == null ? new List<T>() : new List<T>(cache);
            list.Add(indicator);
            cache = list.ToArray();
            return indicator;
        }
    }

    public abstract class StrategyRenderBase : NinjaTrader.NinjaScript.NinjaScriptBase { }
}

namespace NinjaTrader.NinjaScript.DrawingTools
{
    public enum TextPosition { BottomLeft, BottomRight, Center, TopLeft, TopRight }

    public class TextFixed
    {
        public string Tag { get; set; }
        public string Text { get; set; }
        public TextPosition TextPosition { get; set; }
    }

    public static class Draw
    {
        public static readonly Dictionary<string, TextFixed> SimObjects = new Dictionary<string, TextFixed>();

        // Help Guide : Draw.TextFixed(NinjaScriptBase owner, string tag, string text, TextPosition textPosition,
        //              Brush textBrush, SimpleFont font, Brush outlineBrush, Brush areaBrush, int areaOpacity)
        public static TextFixed TextFixed(NinjaTrader.NinjaScript.NinjaScriptBase owner, string tag, string text,
            TextPosition textPosition, Brush textBrush, NinjaTrader.Gui.Tools.SimpleFont font,
            Brush outlineBrush, Brush areaBrush, int areaOpacity)
        {
            TextFixed t = new TextFixed { Tag = tag, Text = text, TextPosition = textPosition };
            SimObjects[tag] = t;
            return t;
        }

        public static TextFixed TextFixed(NinjaTrader.NinjaScript.NinjaScriptBase owner, string tag, string text, TextPosition textPosition)
        {
            return TextFixed(owner, tag, text, textPosition, null, null, null, null, 0);
        }
    }
}
