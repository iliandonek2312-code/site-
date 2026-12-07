#!/usr/bin/env python3
"""
ILIAN VWAP MEAN REVERSION PRO — vérificateur indépendant de l'export CSV.

Recalcule, à partir des seules colonnes OHLCV exportées par NinjaTrader, la VWAP
de session et l'écart-type pondéré par le volume avec un algorithme DIFFÉRENT de
celui de l'indicateur (deux passes, arithmétique décimale exacte à 40 chiffres),
puis compare bougie par bougie : VWAP, σ et les six bandes.

Usage (Windows : installer Python 3 depuis python.org, aucune dépendance) :
    python verify_vwap_csv.py "C:\\Users\\<vous>\\Documents\\NinjaTrader 8\\IlianVwapPro\\<fichier>.csv"
Options :
    --tolerance 1e-6   écart maximal toléré, en points de prix (défaut 1e-6)

Code de sortie : 0 = conforme, 1 = écart détecté, 2 = fichier non vérifiable.

Limite : en mode TICK, les transactions ne sont pas exportées ; seule la géométrie
des bandes (VWAP ± m·σ) est vérifiable. Comparez alors avec une seconde source
(voir la procédure de l'étape 2 dans la documentation).
"""
import argparse
import sys
from decimal import Decimal, getcontext

getcontext().prec = 40

PRICE_SOURCES = {
    "Typical": lambda o, h, l, c: (h + l + c) / 3,
    "OHLC4": lambda o, h, l, c: (o + h + l + c) / 4,
    "HL2": lambda o, h, l, c: (h + l) / 2,
    "Close": lambda o, h, l, c: c,
}


def parse_header(line):
    meta = {}
    for part in line.lstrip("#").strip().split(";")[1:]:
        if "=" in part:
            k, v = part.split("=", 1)
            meta[k.strip()] = v.strip()
    return meta


def two_pass(obs):
    sw = sum(w for _, w in obs)
    mean = sum(p * w for p, w in obs) / sw
    var = sum(w * (p - mean) ** 2 for p, w in obs) / sw
    return mean, var.sqrt()


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("csv")
    ap.add_argument("--tolerance", type=float, default=1e-6)
    args = ap.parse_args()
    tol = Decimal(str(args.tolerance))

    with open(args.csv, encoding="utf-8-sig") as f:
        lines = [l.rstrip("\r\n") for l in f if l.strip()]
    if len(lines) < 3 or not lines[0].startswith("#"):
        print("Fichier non reconnu (en-tête ILIAN VWAP absent).")
        return 2

    meta = parse_header(lines[0])
    cols = lines[1].split(";")
    idx = {name: i for i, name in enumerate(cols)}
    mode = meta.get("mode", "?")
    m = [Decimal(meta.get("m1", "1")), Decimal(meta.get("m2", "2")), Decimal(meta.get("m3", "3"))]
    tick = Decimal(meta.get("tickSize", "0")) or None
    price_fn = PRICE_SOURCES.get(meta.get("price", "Typical"))

    print(f"Fichier   : {args.csv}")
    print(f"Mode      : {mode}   prix : {meta.get('price')}   multiplicateurs : {m[0]} / {m[1]} / {m[2]}   tick : {tick}")
    print(f"Session   : {meta.get('session')}")

    rows = [l.split(";") for l in lines[2:]]
    obs = []
    sessions = 0
    partial_rows = 0
    checked = 0
    worst = {"vwap": (Decimal(0), None), "sigma": (Decimal(0), None), "bands": (Decimal(0), None)}

    def upd(key, err, when):
        if err > worst[key][0]:
            worst[key] = (err, when)

    for r in rows:
        t = r[idx["time"]]
        o, h, l, c, v = (Decimal(r[idx[k]]) for k in ("open", "high", "low", "close", "volume"))
        if r[idx["session_start"]] == "1":
            obs = []
            sessions += 1
        if r[idx["partial_session"]] == "1":
            partial_rows += 1
        if r[idx["valid"]] != "1":
            continue

        vwap = Decimal(r[idx["vwap"]])
        sigma = Decimal(r[idx["sigma"]])
        bands = [Decimal(r[idx[k]]) for k in ("upper1", "upper2", "upper3", "lower1", "lower2", "lower3")]
        expected_bands = [vwap + m[0] * sigma, vwap + m[1] * sigma, vwap + m[2] * sigma,
                          vwap - m[0] * sigma, vwap - m[1] * sigma, vwap - m[2] * sigma]
        for b, e in zip(bands, expected_bands):
            upd("bands", abs(b - e), t)

        if mode == "BAR":
            if v > 0:
                obs.append((price_fn(o, h, l, c), v))
            if not obs:
                continue
            ref_vwap, ref_sigma = two_pass(obs)
            upd("vwap", abs(ref_vwap - vwap), t)
            upd("sigma", abs(ref_sigma - sigma), t)
        checked += 1

    print(f"Bougies   : {len(rows)} lignes, {checked} vérifiées, {sessions} débuts de session")
    if partial_rows:
        print(f"ATTENTION : {partial_rows} bougies appartiennent à une session INCOMPLÈTE (chargée après l'ouverture) :")
        print("            leur VWAP est cohérente avec les données chargées mais pas avec la vraie session.")

    ok = True
    for key, label in (("vwap", "VWAP"), ("sigma", "Écart-type σ"), ("bands", "Bandes = VWAP ± m·σ")):
        if key != "bands" and mode != "BAR":
            print(f"{label:22}: non vérifiable en mode {mode} (transactions non exportées)")
            continue
        err, when = worst[key]
        in_ticks = f" ({err / tick:.2E} tick)" if tick else ""
        status = "OK" if err <= tol else "ÉCART"
        ok &= err <= tol
        print(f"{label:22}: écart max {err:.3E} pt{in_ticks}{'' if when is None else ' le ' + when}  -> {status}")

    print("RÉSULTAT  : " + ("CONFORME" if ok else "NON CONFORME"))
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
