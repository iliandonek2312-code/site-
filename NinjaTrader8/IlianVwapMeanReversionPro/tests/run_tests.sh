#!/usr/bin/env bash
# Vérifications hors plateforme de l'étape 1 (nécessite le SDK .NET 8 et Python 3).
#   1. Compilation C# 5 / .NET Framework 4.8 contre la maquette de l'API NinjaTrader
#   2. Tests du moteur et de l'indicateur piloté par le simulateur de flux
#   3. Vérification indépendante (Python, décimal) du CSV exporté par l'indicateur
# Ne remplace PAS la compilation F5 dans NinjaTrader 8 ni la validation sur graphique réel.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$(mktemp -d)"
trap 'rm -rf "$OUT"' EXIT

echo "### 1/3 Compilation de contrôle (net48, LangVersion 5, warnings = erreurs)"
dotnet build "$ROOT/tests/CompileCheck/CompileCheck.csproj" -nologo -v q

echo "### 2/3 Tests moteur + simulateur"
dotnet run -c Release --project "$ROOT/tests/CoreTests/CoreTests.csproj" -- "$OUT"

echo "### 3/3 Vérification indépendante du CSV exporté"
python3 "$ROOT/tools/verify_vwap_csv.py" "$(ls "$OUT"/IlianVwapPro/*.csv | head -1)"
