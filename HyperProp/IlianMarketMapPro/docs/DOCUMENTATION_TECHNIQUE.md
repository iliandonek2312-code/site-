# Documentation technique — ILIAN MARKET MAP PRO v1.0.0

Ce document décrit **chaque calcul** du script `ilian_market_map_pro.js`, avec les réglages par
défaut entre parenthèses. Notations : bougie *i* = `{ time, o, h, l, c, v }` ; O, H, L, C, V ses
champs ; *tick* = pas de prix de l'instrument ; *d* = +1 pour **SUPPLY** (pivot haut, zone au-dessus
du prix), −1 pour **DEMAND** (pivot bas). X = H pour *d* = +1, L pour *d* = −1. Les règles de zones
sont écrites **une seule fois** avec *d* : DEMAND est le miroir exact de SUPPLY (vérifié par test en
retournant tous les prix autour d'un axe : mêmes indices, mêmes volumes relatifs, bords symétriques).

## 1. Contrat et exécution

- Réglages : déclarations `input.*` en tête de script (51). Point d'entrée
  `compute(bars, inputs, hp, chart)` : lecture des réglages (`readParams`), une analyse causale
  (`analyze`), puis la construction de la sortie (`buildOutput`).
- Tick, symbole et unité de temps : `chart` d'abord ; à défaut, préréglage du symbole (NQ / MNQ
  0,25 ; GC / MGC 0,1 ; détection par préfixe de symbole ou description « Nasdaq » / « Gold »),
  sinon le réglage manuel.
- Sortie : une courbe (VWAP), des boîtes (lignes du profil, zones), des lignes (POC, raccord VWAP,
  VAH / VAL), des étiquettes de prix, un tableau facultatif. Aucune API interdite par le bac à
  sable ; aucune alerte (les scripts Hyperprop n'en émettent pas).
- Erreurs : tout réglage ou donnée invalide arrête le script avec un message `ILIAN MARKET MAP : …`
  (volume absent sur toutes les bougies, bougie illisible, tick invalide, Value Area hors 0–100 %,
  épaisseur minimale > maximale).
- Durée hors plateforme : 20 000 et 60 000 bougies 1 min en moins de 50 ms (budget Hyperprop : 5 000 ms).

## 2. Sessions

- RTH (défaut) : 09:30 → 16:00 heure de New York, fin exclue ; Globex : 18:00 → 17:00 ; fenêtre libre :
  deux heures `HH:MM` (peut passer minuit). Une session est identifiée par sa date de départ.
- Heure de New York par la règle américaine (2e dimanche de mars → 1er dimanche de novembre,
  02:00 locale), indépendante du fuseau de l'ordinateur ; testée contre l'API `Intl` de Node sur des
  données d'été et d'hiver.
- La **première session chargée** est dite *incomplète* si la première bougie arrive après son
  ouverture : sa VWAP et son profil sont masqués (réglage « Masquer la session incomplète du début »),
  car il leur manque des bougies.

## 3. VWAP

- *p_i* = (H + B + C) / 3 (défaut ; ou ohlc4, hl2, clôture), poids *v_i* = volume ; bougies sans volume ignorées.
- VWAP_i = Σ v·p / Σ v depuis la première bougie de la session, par l'algorithme incrémental de West
  (stable numériquement). Remise à zéro à l'ouverture de chaque session.
- Tracé : jamais entre deux sessions (« Couper la VWAP entre deux sessions ») ; l'étiquette `VWAP 20,831.24`
  et un raccord pointillé vers le bord droit n'apparaissent que si la dernière bougie est dans la session.
- Test : égalité à 1e-7 avec un recalcul bougie par bougie (RTH, Globex, fenêtre libre, source clôture).

## 4. Profil de volume

Calculé pour les `profileSessions` (1) plus récentes sessions complètes, la plus récente d'abord.

1. **Grille** : lignes de hauteur *h* = rowTicks × tick alignées sur les multiples de *h* ; une ligne
   couvre [bas, haut[. rowTicks = 0 → automatique : NQ 10 ticks (2,5 pts) en 1 min et 20 ticks (5 pts)
   en 5 min ; GC 5 ticks (0,5 pt) en 1 min et 10 ticks (1 pt) en 5 min ; autres instruments 10 puis 20.
   Plus de 200 lignes → *h* double jusqu'à ≤ 200. Un plus haut exactement sur une frontière n'ouvre
   pas de ligne vide au-dessus.
2. **Répartition** (uniforme) : le volume *v* d'une bougie [B, H] est réparti entre les lignes au
   prorata de la longueur de recouvrement : `v × recouvrement / (H − B)`. Bougie sans étendue : sur la
   ligne de son prix. Variante « prix typique » : tout *v* sur la ligne de (H + B + C) / 3.
   Le volume total des lignes est égal au volume de la session (test, tolérance 1e-6).
3. **POC** : ligne de volume maximal, **la plus basse en cas d'égalité** ; prix = centre de la ligne,
   arrondi au tick.
4. **Value Area** (70 %) : cible = 70 % du volume total. On part du POC ; à chaque pas, on compare la
   somme des **deux lignes** au-dessus à la somme des deux lignes en dessous et on ajoute **la paire**
   la plus fournie (égalité : on monte) ; s'il ne reste qu'une ligne de ce côté, on n'en ajoute
   qu'une. On s'arrête dès que la cible est atteinte. VAH = haut de la dernière ligne, VAL = bas de la
   première. (Test : cas construits à la main dans les deux sens, y compris l'égalité.)
5. **Dessin** : une boîte par ligne non vide, de x₁ = (indice de la 1re bougie de la session) − 0,5
   à x₁ + largeur, largeur = `profileWidth` (30) × volume de la ligne ÷ volume du POC (minimum 0,3).
   Couleur : ligne du POC (rose vif), lignes de la Value Area (rose), autres (gris). La ligne du POC
   (tirets blancs) va de x₁ au bord droit pour la session en cours, ou jusqu'à la dernière bougie de
   la session pour une session passée ; VAH / VAL (option) de même.
6. **Séance en cours** : le profil inclut la bougie en cours ; il est « en développement ».

## 5. Zones Supply / Demand sur pivots pondérés par le volume

Toutes les bougies chargées sont parcourues une fois, de la plus ancienne à la plus récente.
Seules les **bougies closes** comptent : avec la dernière bougie « en cours » (défaut), la dernière
bougie close est *n − 2* ; en mode horloge, *n − 1* si l'heure de sa fin est passée.

1. **Pivot** *p* (L = 8 à gauche, R = 4 à droite) : *d·X_p* strictement supérieur à *d·X_{p−j}* pour
   *j* = 1…L et supérieur ou égal à *d·X_{p+j}* pour *j* = 1…R. Il est **connu à k = p + R**. Si
   deux extrêmes sont égaux à moins de R bougies, c'est le premier qui devient le pivot.
2. **Volume relatif** : ratio = (Σ V sur [p − L, p + R] ÷ (L + R + 1)) ÷ moyenne de V sur les 20
   bougies qui précèdent *p − L*. Pas assez d'historique, volume nul ou ATR indisponible → pas de zone.
   Ratio < 1,2 → pivot refusé (0 = aucun filtre). Le ratio est affiché.
3. **Bords** : extérieur = X_p (extrême du pivot). Intérieur : *e* = moyenne, pondérée par V, des bords
   de corps `max(O, C)` (SUPPLY) ou `min(O, C)` (DEMAND) des bougies [p − B, p + B], B = 2 (plafonné à
   min(L, R) pour n'utiliser que des bougies connues). Épaisseur = |extérieur − *e*|, **bornée à
   [0,3 ; 1,5] × ATR(14) à la bougie *k*** (ATR de Wilder, amorcé par la moyenne des 14 premières
   étendues), puis bord intérieur arrondi au tick.
4. **Création** : la zone est ajoutée à la bougie *k* et dessinée à partir de **x = k + 0,5** (jamais
   rétroactivement). Si elle chevauche une zone active du même côté **plus fournie** (ratio supérieur),
   elle est ignorée ; sinon elle **remplace** les zones chevauchées (fin « remplacée » à *k*).
5. **Fin** : à partir de la bougie *k + 1*, la zone se termine « cassée » si la clôture (ou la mèche, en
   option) dépasse strictement son bord extérieur ; « expirée » quand *i − k* > 300. Une clôture
   exactement sur le bord ne casse pas.
6. **Affichage** : les `zonesPerSide` (2) plus récentes zones **actives** de chaque côté, de *k + 0,5*
   à bord droit + 0,5, étiquette `Supply 1.4×` / `Demand 1.3×`. Option : zones terminées (100 au
   maximum, estompées, de *k + 0,5* à *fin + 0,5*, étiquette avec la raison).

## 6. Pas de repaint

- **Zones** : la création et la fin d'une zone ne dépendent que de bougies closes jusqu'à la bougie
  courante. Test : pour une vingtaine de coupes de l'historique, la liste des zones de la coupe est
  exactement la liste complète restreinte aux zones créées (et aux fins survenues) avant la coupe.
  Test : remplacer la bougie en cours par une bougie extrême ne change aucune zone.
- **VWAP** : chaque valeur ne dépend que des bougies de la session jusqu'à elle ; test d'égalité
  exacte des valeurs entre l'historique complet et chaque coupe.
- **Profils passés** : POC, VAH, VAL identiques que l'historique soit complet ou coupé après la session.
- **En développement** : VWAP, profil, POC et Value Area de la session en cours (section 4.6).
- Exception documentée : la VWAP et le profil d'une session **incomplète au début** de l'historique
  sont masqués ; l'ATR (donc l'épaisseur des zones) dépend du point de départ des données chargées.

## 7. Limites de sortie Hyperprop

2 000 boîtes visibles au maximum, rendues de la plus récente à la plus ancienne. Sorties mesurées
(NQ / GC, 1 et 5 min, 5 sessions de profil, zones terminées activées, VAH / VAL et tableau) : au plus
337 boîtes dont 101 zones, 15 lignes, 3 étiquettes. Toutes les coordonnées sont des nombres finis, avec
*x₂ > x₁* et *y₁ > y₂* pour les boîtes.

## 8. Ce qui n'est pas calculé

Delta, bid / ask, footprint, order flow : indisponibles dans Hyperprop, jamais simulés. Aucun signal,
aucun ordre, aucune estimation de probabilité.
