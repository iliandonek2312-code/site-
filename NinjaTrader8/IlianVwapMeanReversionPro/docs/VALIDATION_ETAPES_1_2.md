# Procédure de validation — Étape 1 (VWAP Engine) et Étape 2 (bandes de déviation)

Objectif : décider **objectivement** si l'étape 1 est validée avant de passer à l'étape 3
(Extension Detector). Chaque test a un **résultat attendu** ; notez OK / KO et, en cas de KO,
joignez une capture et le texte exact du panneau ou de l'erreur.

Prérequis : installation faite selon le [README §2](../README.md#2-installation-dans-ninjatrader-8),
connexion NinjaTrader active avec un flux de données CME (voir [HYPERPROP.md](HYPERPROP.md) :
ce flux n'est **pas** celui d'HyperProp).

---

## A. Compilation (étape 1)

| # | Action | Attendu |
|---|---|---|
| A1 | NinjaScript Editor → ouvrir l'indicateur → **F5** | « Compiled successfully » / aucune ligne d'erreur. |
| A2 | Rouvrir NinjaTrader | L'indicateur est toujours présent dans *Indicators → ILIAN*. |

En cas d'erreur : copiez **toutes** les lignes d'erreur (fichier, ligne, code CS). Elles diront
quelle signature diffère de la maquette utilisée pour la compilation de contrôle.

## B. Graphiques de test

Créez quatre graphiques, **chargés par jours** (*Data Series → Load data based on : Days*, 5 jours) :

| Graphique | Instrument | Période | Trading hours |
|---|---|---|---|
| G1 | NQ (contrat front) | 1 min | `CME US Index Futures ETH` |
| G2 | NQ | 5 min | `CME US Index Futures RTH` |
| G3 | GC (contrat front) | 1 min | modèle par défaut de l'instrument (voir *Tools → Instruments*) |
| G4 | GC | 5 min | idem |

Ajoutez l'indicateur avec les réglages par défaut (Bar-Based, Typical, 1/2/3, OnBarClose).

## C. VWAP Engine — mode Bar-Based (étape 1)

| # | Action | Attendu |
|---|---|---|
| C1 | Lire le panneau moteur | `Mode : BAR-BASED (approximation OHLCV, prix typique HLC/3)`, nom du modèle de session correct, début de session cohérent. |
| C2 | Repérer l'ouverture de chaque session (G1 : ouverture ETH, 17:00 heure de Chicago ; G2 : ouverture RTH), heure affichée selon le fuseau réglé dans NinjaTrader | La VWAP repart **près du prix d'ouverture** et ne garde aucune trace de la session précédente ; aucun trait vertical entre deux sessions (la 1re bougie n'est pas tracée si « Couper la ligne » est actif). |
| C3 | G2 (RTH) : bougies hors séance | Aucune bougie ETH affichée (c'est le modèle de la série qui filtre). |
| C4 | Data Box (Ctrl+F) sur 3 bougies au hasard | VWAP et 6 bandes affichées ; Upper k − VWAP = VWAP − Lower k. |
| C5 | **Repaint** : faire une capture, attendre 15 bougies en temps réel, puis *clic droit → Reload NinjaScript* (F5 sur le graphique) | Les 15 bougies closes ont **exactement** les mêmes valeurs (Data Box) avant/après rechargement. |
| C6 | Passer `Calculate` sur **On each tick** et observer 5 bougies | La bougie en cours bouge (provisoire, signalé dans le panneau) ; une fois close, sa valeur ne change plus et reste identique après un *Reload NinjaScript*. |
| C7 | Changer *Data Series → Load data based on : Bars* (500 bougies) sur G1 | Si la 1re bougie chargée n'est pas l'ouverture de session : `!! SESSION INCOMPLÈTE` dans le panneau. |
| C8 | Comparaison externe (facultatif) : même instrument, même contrat et même session sur une autre plateforme (VWAP de session, hlc3, bandes « standard deviation ») | Écarts faibles et stables. Un écart qui grandit au fil de la séance signale une différence de données (volume, contrat, session) ou une anomalie à me signaler. |

## D. Mode Tick-Based (étape 1)

1. *Tools → Options → Market Data* → cocher **Show Tick Replay**.
2. Sur G1 puis G3 : *Data Series* → cocher **Tick Replay** ; indicateur → *Mode de calcul* = `TickBased`.

| # | Action | Attendu |
|---|---|---|
| D1 | Lire le panneau | `Mode : TICK-BASED (transaction par transaction, Tick Replay)`. |
| D2 | Ligne *Contrôle* | Volume transactions / volume bougies = **100,00 %** ; *bougies en écart* = **0** ; *transactions tardives* = **0** (ou très proche de 0 ; noter les valeurs exactes). |
| D3 | Décocher Tick Replay en gardant `TickBased` | `!! TICK-BASED INDISPONIBLE : Tick Replay désactivé … -> calcul BAR-BASED`. |
| D4 | `TickBased` sur un graphique 2000 ticks ou Range | `!! TICK-BASED INDISPONIBLE : bougies non temporelles …`. |
| D5 | Repaint en Tick-Based : refaire C5 | Valeurs identiques avant/après rechargement (si le fournisseur renvoie le même historique tick). |

Si D2 n'est pas à 0 bougie en écart : notez le nombre et l'heure de quelques bougies concernées.
Cela indique soit une convention de frontière différente de t < T, soit un historique tick
incomplet chez le fournisseur.

## E. Bandes de déviation (étape 2)

| # | Action | Attendu |
|---|---|---|
| E1 | Masquer une à une les 6 bandes et la VWAP | Seule la ligne concernée disparaît. |
| E2 | Plots : changer couleur / épaisseur / style de +2σ | Pris en compte, conservé après sauvegarde du workspace. |
| E3 | Multiplicateurs 0,5 / 1,5 / 2,5 | Bandes resserrées en proportion ; Upper1 − VWAP = 0,5·σ (Data Box). |
| E4 | **Export CSV** : *4. Validation → Exporter un CSV* = vrai, sur G1 et G3, puis retirer l'indicateur (ou fermer le graphique) | Un fichier par graphique dans `Documents\NinjaTrader 8\IlianVwapPro\`. |
| E5 | `python verify_vwap_csv.py "<chemin du CSV>"` (Python 3 sur le PC, aucune dépendance) | `RÉSULTAT : CONFORME` ; écarts VWAP / σ / bandes ≤ 1·10⁻⁶ pt. |
| E6 | Ouvrir le CSV dans Excel (*Données → À partir d'un fichier texte*, séparateur `;`, séparateur décimal `.`) | Colonnes lisibles ; `session_start = 1` à chaque ouverture ; `partial_session = 1` seulement pour une session incomplète. |
| E7 | Mesure Bar-Based vs Tick-Based (sur G1/G3) : exporter un CSV en `BarBased` puis un en `TickBased` (Tick Replay), comparer la colonne `vwap` | Donne l'écart réel en ticks sur NQ et GC : il servira à fixer les seuils de l'étape 3. |

## F. Performance

| # | Action | Attendu |
|---|---|---|
| F1 | Temps de chargement de G1 en Bar-Based (5 jours) | Pas de différence perceptible par rapport au graphique sans indicateur. |
| F2 | Temps de chargement de G1 en Tick-Based (Tick Replay, 5 jours) | Plus long : noter la durée (secondes). |
| F3 | Temps réel en séance active, `On each tick`, 30 min | Pas de gel du graphique ; CPU NinjaTrader raisonnable. |

## G. Compatibilité HyperProp (section 16)

Voir [HYPERPROP.md](HYPERPROP.md) §4 : vérifications à faire avec HyperProp et votre prop firm,
puis test réel sur compte de démonstration.

---

## Retour attendu pour valider l'étape 1

- Résultats A1–A2, C1–C8, D1–D5, E1–E7, F1–F3 (OK/KO, valeurs du panneau pour D2, écarts pour E7).
- Une capture du panneau moteur sur NQ 1 min et GC 1 min.
- Votre configuration réelle : fournisseur de données NinjaTrader, contrat (NQ ou MNQ, GC ou MGC),
  modèle de session souhaité (ETH ou RTH).

L'étape 3 (Extension Detector) ne commence qu'après ce retour.
