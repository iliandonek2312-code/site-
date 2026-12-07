// Remplace WPF (System.Windows.Media) pour exécuter les tests sous .NET 8 / Linux.
// La compilation de contrôle (tests/CompileCheck) utilise, elle, le vrai WPF de .NET Framework 4.8.
namespace System.Windows.Media
{
    public abstract class Brush { }

    public sealed class SolidColorBrush : Brush
    {
        public SolidColorBrush(string name) { Name = name; }
        public string Name { get; }
        public override string ToString() => Name;
    }

    public static class Brushes
    {
        public static Brush Black { get; } = new SolidColorBrush("Black");
        public static Brush DimGray { get; } = new SolidColorBrush("DimGray");
        public static Brush Gainsboro { get; } = new SolidColorBrush("Gainsboro");
        public static Brush Gold { get; } = new SolidColorBrush("Gold");
        public static Brush IndianRed { get; } = new SolidColorBrush("IndianRed");
        public static Brush LightCoral { get; } = new SolidColorBrush("LightCoral");
        public static Brush LightGreen { get; } = new SolidColorBrush("LightGreen");
        public static Brush LimeGreen { get; } = new SolidColorBrush("LimeGreen");
        public static Brush MediumSeaGreen { get; } = new SolidColorBrush("MediumSeaGreen");
        public static Brush Red { get; } = new SolidColorBrush("Red");
        public static Brush Transparent { get; } = new SolidColorBrush("Transparent");
    }
}
