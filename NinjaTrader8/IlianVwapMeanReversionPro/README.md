# ILIAN VWAP MEAN REVERSION PRO — NinjaTrader 8

Indicateur NinjaScript (C#) de **mean reversion autour de la VWAP** pour **NQ** et **GC**
(1 min / 5 min), développé **étape par étape avec validation** (section 15 du cahier des charges).

> **Statut : ÉTAPE 1 / 8 livrée — VWAP Engine — en attente de votre validation.**
> Les modules Extension, Reversal, Trend, Order Flow, Scoring, Signaux, Dashboard, Alertes,
> Presets et Backtest ne sont **pas** encore développés : ils ne le seront qu'après validation
> de cette étape (puis de chacune des suivantes).
>
> Outil d'analyse uniquement : **aucun ordre n'est envoyé**, aucune connexion externe,
> aucun système de licence.

> **Point bloquant HyperProp — à lire avant tout** : d'après la documentation publique
> d'HyperProp, c'est une **plateforme web autonome** (pas un courtier ni un flux de données
> NinjaTrader). Un indicateur NinjaScript ne peut donc ni tourner « dans » HyperProp ni lire son
> flux. Détails, sources et configuration possible : [`docs/HYPERPROP.md`](docs/HYPERPROP.md).
> **Pour afficher l'indicateur dans Hyperprop**, utilisez la version Hyperprop Script :
> [`HyperProp/IlianVwapMeanReversionPro/`](../../HyperProp/IlianVwapMeanReversionPro/README.md).

---

## 1. Contenu livré (étape 1)

| Fichier | Rôle | À copier dans NinjaTrader ? |
|---|---|---|
| `src/AddOns/IlianVwapPro/IlianVwapCore.cs` | Moteur de calcul **sans dépendance NinjaTrader** : statistiques pondérées, sessions, attribution des transactions | **Oui** |
| `src/Indicators/ILIAN/IlianVwapMeanReversionPro.cs` | Indicateur NinjaTrader : plots, sessions, modes, panneau moteur, export CSV | **Oui** |
| `tools/verify_vwap_csv.py` | Vérificateur **indépendant** (Python, décimal exact) de l'export CSV | Non (s'exécute sur PC) |
| `tests/` | Maquette de l'API NT8, compilation de contrôle C# 5 / .NET 4.8, simulateur et 25 tests | **Non** |
| `docs/VALIDATION_ETAPES_1_2.md` | Procédure de test sur NQ et GC (étapes 1 et 2) | — |
| `docs/ARCHITECTURE.md` | Architecture modulaire et feuille de route des étapes 3 à 8 | — |
| `docs/HYPERPROP.md` | Compatibilité HyperProp : constats, sources, configuration possible | — |

## 2. Installation dans NinjaTrader 8

1. Copier les **deux** fichiers `.cs` en respectant les dossiers :
   - `IlianVwapCore.cs` → `Documents\NinjaTrader 8\bin\Custom\AddOns\IlianVwapPro\`
   - `IlianVwapMeanReversionPro.cs` → `Documents\NinjaTrader 8\bin\Custom\Indicators\ILIAN\`

   (créer les dossiers `IlianVwapPro` et `ILIAN` s'ils n'existent pas). Ne copier **aucun**
   fichier du dossier `tests/` : ce sont des maquettes qui entreraient en conflit avec NinjaTrader.
2. Control Center → **New → NinjaScript Editor**, ouvrir `Indicators > ILIAN > IlianVwapMeanReversionPro`,
   puis **F5** (compiler). Le bas de l'éditeur ne doit afficher **aucune erreur**. En cas d'erreur, me
   transmettre le texte exact (fichier, ligne, code CSxxxx).
3. Sur un graphique : clic droit → **Indicators…** → dossier **ILIAN** → *ILIAN VWAP Mean Reversion PRO*.
4. Pour d'autres PC, une fois la compilation validée : **Tools → Export → NinjaScript Add-On…**
   génère une archive `.zip` officielle, importable via **Tools → Import → NinjaScript Add-On…**.
   Je ne fournis pas d'archive `.zip` faite à la main : son format interne n'est garanti que s'il
   est produit par NinjaTrader.

Les fichiers sont enregistrés en UTF-8 avec BOM (les accents restent corrects, quelle que soit la page de code Windows).

## 3. Paramètres

| Groupe | Paramètre | Défaut | Effet |
|---|---|---|---|
| 1. Moteur VWAP | **Mode de calcul** | `BarBased` | `BarBased` : un point (prix représentatif, volume) par bougie. `TickBased` : chaque transaction (prix, volume). Voir §4.3. |
| | **Prix représentatif (Bar-Based)** | `Typical` | `Typical` = (H+L+C)/3, `OHLC4`, `HL2`, `Close`. Ignoré en Tick-Based. |
| 2. Bandes | **Multiplicateur bande 1 / 2 / 3** | 1 / 2 / 3 | Bande = VWAP ± m·σ (0,1 à 10). |
| | **Afficher VWAP, ±1σ, ±2σ, ±3σ** | oui | Masquage **individuel** de chaque ligne. Le calcul interne continue (les modules suivants en ont besoin). |
| | **Couper la ligne entre sessions** | oui | N'affiche pas la 1re bougie de chaque session, pour éviter un trait vertical entre deux sessions. Ne change pas le calcul. |
| 3. Panneau moteur | Afficher / position / taille du texte | oui / haut gauche / 11 | Panneau de diagnostic de l'étape 1 (le vrai dashboard arrive à l'étape 7). |
| 4. Validation | **Exporter un CSV de validation** | non | Écrit chaque bougie close dans `Documents\NinjaTrader 8\IlianVwapPro\`. |
| Plots (natif NT) | Couleur, épaisseur, style de chaque ligne | VWAP or 2 px ; bandes hautes rouges, basses vertes ; ±1σ en tirets | Réglages standard NinjaTrader, sauvegardés avec le workspace/template. |
| Data Series (natif NT) | **Trading hours** | modèle de l'instrument | **Modèle de session utilisé pour la réinitialisation** (ex. `CME US Index Futures ETH` ou `RTH` pour NQ). |
| Data Series (natif NT) | **Tick Replay** | non | Requis pour le mode Tick-Based (voir §4.3). |

Les cinq paramètres marqués `[NinjaScriptProperty]` (mode, prix, trois multiplicateurs) sont
aussi accessibles depuis une stratégie : `IlianVwapMeanReversionPro(IlianVwapMode.BarBased, IlianVwapPriceSource.Typical, 1, 2, 3)`.

## 4. Documentation technique — étape 1

### 4.1 Formules

Pour une session S et les observations (pᵢ, vᵢ) disponibles jusqu'à la fin de la bougie courante :

```
VWAP = Σ vᵢ·pᵢ / Σ vᵢ
σ    = √( Σ vᵢ·(pᵢ − VWAP)² / Σ vᵢ )        (écart-type pondéré par le volume, de population)
Bande k = VWAP ± m_k · σ                     (m = 1, 2, 3 par défaut)
```

σ est calculé par l'**algorithme incrémental de West** (Welford pondéré), et non par la formule
`Σv·p²/Σv − VWAP²`. À l'échelle de NQ (≈ 21 000 points, millions de contrats), cette formule soustrait
deux nombres d'environ 10¹⁴ presque égaux. Sur 5 millions de contrats, le test mesure une erreur de
3,6·10⁻⁷ pt avec la formule naïve, contre 6·10⁻¹⁴ pt avec West. Les deux restent négligeables ici,
mais seule la seconde est garantie quelle que soit la durée de la session.

### 4.2 Sessions

- Réinitialisation sur `Bars.IsFirstBarOfSession`, donc selon le **modèle Trading Hours de la série
  de données**. Pour changer de modèle : *Data Series → Trading hours*.
- Le panneau affiche le nom du modèle et le début de session (`SessionIterator(Bars).GetNextSession`,
  appelé une seule fois par session).
- **Session incomplète** : si le graphique est chargé par nombre de bougies et commence après
  l'ouverture, la 1re session est signalée `SESSION INCOMPLÈTE → VWAP non fiable` (panneau + colonne CSV).
  Le chargement par *jours* évite ce cas.
- Pas de VWAP « RTH » sur un graphique « ETH » à cette étape : l'API documentée ne le permet pas
  proprement. Voir [Limites](#6-limites-techniques-étape-1).

### 4.3 Bar-Based ≠ Tick-Based

| | Bar-Based | Tick-Based |
|---|---|---|
| Observation | 1 par bougie : prix représentatif × volume de la bougie | 1 par transaction : prix × taille |
| Exactitude | **Approximation** : suppose tout le volume de la bougie au prix typique | VWAP **exacte** des transactions reçues |
| σ | Ignore la dispersion à l'intérieur des bougies (sous-estimée) | Dispersion réelle des transactions |
| Prérequis | Aucun | **Tick Replay** activé + historique tick du fournisseur + bougies Minute/Second |
| Coût | Négligeable | Élevé (chaque transaction historique est rejouée) |

Le mode Bar-Based **n'est jamais présenté comme équivalent** : le panneau affiche
`BAR-BASED (approximation OHLCV, prix …)`. Sur les données synthétiques des tests, l'écart
VWAP bar / tick est en moyenne de 0,74 tick (max 7,8), et σ bar ≈ 0,92 × σ tick.
L'écart réel sur NQ/GC se mesure avec la procédure de l'étape 2.

Si `TickBased` est demandé mais impossible (Tick Replay désactivé, ou bougies Tick/Range/Renko…),
l'indicateur calcule **tout** l'historique en Bar-Based et l'affiche en clair (`TICK-BASED INDISPONIBLE : …`).
Il ne mélange jamais un historique Bar-Based avec un temps réel Tick-Based.

### 4.4 Attribution des transactions (Tick-Based)

NinjaTrader documente qu'en Tick Replay, `OnMarketData` est appelé **après** le `OnBarUpdate`
de la même transaction, et qu'en `OnBarClose` la clôture d'une bougie est signalée par la
première transaction de la suivante. Pour ne pas dépendre de cet ordre, chaque transaction est
rattachée à sa bougie par son **horodatage** : une bougie horodatée T (fin) contient les
transactions t < T. Une transaction horodatée exactement T appartient donc à la bougie suivante,
comme pour les bougies Minute de NinjaTrader.

Contrôle en conditions réelles, affiché dans le panneau : *volume transactions / volume bougies*
(attendu **100,00 %**), *bougies en écart* (attendu **0**) et *transactions tardives* (attendu **0**).

### 4.5 Repaint et fuite de données futures

- Chaque bougie est intégrée **une seule fois** à l'état de session, avec ses valeurs **définitives**
  (index `[1]`), au premier passage sur la bougie suivante. Les mises à jour intrabar travaillent sur
  une copie et ne touchent jamais l'état validé.
- `OnBarClose` (défaut) : valeur définitive dès l'affichage.
- `OnEachTick` / `OnPriceChange` : la bougie en cours est **provisoire** (signalé dans le panneau).
  À sa clôture, elle reçoit sa valeur définitive : exactement celle qu'un rechargement du graphique
  recalculerait. Cela couvre le volume arrivé sans changement de prix, que `OnPriceChange` ne signale pas.
- Aucune lecture de `[−1]`, aucune série d'unité supérieure, aucune donnée postérieure à la bougie.

Prouvé par les tests (§5) : historique = temps réel **bit à bit** pour les 3 modes `Calculate`.
La valeur d'une bougie k calculée sur des données tronquées à k est identique à celle du calcul complet.

### 4.6 Sorties publiques (pour les étapes suivantes et les stratégies)

`VwapSeries`, `SigmaSeries`, `Upper1Series…Upper3Series`, `Lower1Series…Lower3Series`,
`SessionVolumeSeries`, `ValidSeries` (bool), `IsTickModeEffective`. Elles sont toujours calculées,
même quand la ligne correspondante est masquée.

## 5. Vérifications effectuées (hors NinjaTrader)

Lancement : `tests/run_tests.sh` (SDK .NET 8 + Python 3).

1. **Compilation de contrôle** : .NET Framework 4.8 (comme NT8), **C# 5**, avertissements traités comme
   erreurs, WPF réel. L'API NinjaTrader est une maquette qui reprend les signatures relevées dans le
   Help Guide officiel. Résultat : 0 erreur, 0 avertissement. Un fichier témoin vérifie que la syntaxe
   C# 6 et une API inexistante sont bien rejetées.
2. **25 tests** (moteur + indicateur complet piloté par un simulateur de flux) : 25/25 réussis. Ils couvrent :
   la conformité au calcul deux passes en décimal (1 et 5 min, 4 prix représentatifs), la réinitialisation
   de session, l'identité historique/temps réel en `OnEachTick`, `OnPriceChange` et `OnBarClose`,
   l'absence de fuite du futur, le Tick-Based dans les deux ordres d'événements, les replis Bar-Based,
   la géométrie et le masquage des bandes, la session incomplète, le panneau et l'export CSV sous culture fr-FR.
3. **Vérificateur indépendant** de l'export CSV : écart max 9·10⁻¹² pt → CONFORME. Une VWAP faussée
   d'un tick est bien détectée (NON CONFORME).

Ce que ces vérifications ne prouvent **pas** : la compilation réelle (seul **F5 dans NinjaTrader**
valide les vraies signatures de la plateforme) et le comportement exact de NinjaTrader en direct (le
simulateur modélise l'ordre des événements d'après la documentation). Ces deux points sont l'objet de
la [procédure de validation](docs/VALIDATION_ETAPES_1_2.md).

## 6. Limites techniques (étape 1)

1. **Compilation non exécutée dans NinjaTrader** (indisponible ici) : compilation de contrôle contre une
   maquette uniquement. `NinjaTrader.Core.Globals.UserDataDir` et `Update()` sont des membres standard
   des exemples NinjaTrader, mais je ne les ai pas retrouvés dans les pages du Help Guide consultées.
2. **Bar-Based = approximation** (§4.3), surtout sur les bougies à grand range ou à gros volume.
3. **Tick-Based** : dépend du Tick Replay et de la profondeur d'historique tick du fournisseur ; lourd en
   CPU/mémoire ; limité aux bougies Minute/Second. Convention t < T à confirmer sur la plateforme via le
   compteur « bougies en écart ».
4. **Session = modèle de la série** : pas de VWAP RTH sur un graphique ETH. Le seul constructeur documenté
   est `SessionIterator(Bars)`, et une série secondaire avec un autre modèle bloquerait les mises à jour
   hors de ses heures (documenté pour `AddDataSeries`).
5. **Début de session** : 1re bougie σ = 0 en Bar-Based (une seule observation), bandes très serrées
   pendant les premières minutes. Le module Extension (étape 3) devra imposer un temps de chauffe.
6. **Bougie en cours** provisoire en `OnEachTick` / `OnPriceChange` (par construction).
7. `OnMarketData` est déclaré même en Bar-Based (petit coût CPU en temps réel ; méthode ignorée).
8. **CSV** : la bougie en formation n'est pas exportée ; en temps réel, les lignes sont écrites sur disque
   à la fermeture de l'indicateur.
9. La 1re bougie de chaque session n'est pas tracée si « Couper la ligne entre sessions » est actif.

## 7. Améliorations futures

Voir [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) pour la feuille de route complète (étapes 3 à 8,
modules 3 à 13). Spécifiques au moteur VWAP :
- VWAP ancrée sur un modèle différent du graphique (RTH sur ETH) via un calendrier de sessions propre
  (fuseaux horaires et jours fériés à gérer), si le besoin est confirmé ;
- VWAP hebdomadaire / ancrée sur une date choisie ;
- zones colorées entre bandes (rendu SharpDX dans `OnRender`) ;
- bougie en formation incluse dans l'export CSV.
