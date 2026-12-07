// =============================================================================
//  MAQUETTE — usage TEST UNIQUEMENT (ne pas copier dans NinjaTrader).
//
//  Dans NinjaTrader, les classes partielles Indicator, Strategy et
//  MarketAnalyzerColumn sont définies dans l'assembly NinjaTrader.Custom ; la
//  région "NinjaScript generated code" de chaque indicateur les complète.
//  Ces déclarations minimales permettent de compiler cette région hors plateforme.
// =============================================================================

namespace NinjaTrader.NinjaScript.Indicators
{
    public partial class Indicator : NinjaTrader.Gui.NinjaScript.IndicatorRenderBase
    {
    }
}

namespace NinjaTrader.NinjaScript.Strategies
{
    public partial class Strategy : NinjaTrader.Gui.NinjaScript.StrategyRenderBase
    {
        protected NinjaTrader.NinjaScript.Indicators.Indicator indicator = new NinjaTrader.NinjaScript.Indicators.Indicator();
    }
}

namespace NinjaTrader.NinjaScript.MarketAnalyzerColumns
{
    public partial class MarketAnalyzerColumn : MarketAnalyzerColumnBase
    {
        protected NinjaTrader.NinjaScript.Indicators.Indicator indicator = new NinjaTrader.NinjaScript.Indicators.Indicator();
    }
}
