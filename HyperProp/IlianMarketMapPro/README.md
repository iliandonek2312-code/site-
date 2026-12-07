# ILIAN MARKET MAP PRO — Hyperprop Script (v1.0.0)

Carte de marché pour les futures **NQ / MNQ** et **GC / MGC** (1 min et 5 min) sur le terminal
**Hyperprop**, dessinée à partir de votre capture NQ1! 5 min : **profil de volume** de la séance
(à gauche, Value Area en rose), **POC** en tirets avec son prix, **VWAP** de séance avec son prix,
et **zones Supply / Demand** construites sur des **pivots pondérés par le volume**.

> **Statut : conforme au contrat officiel Hyperprop Script
> ([docs.hyperprop.com/indicators](https://docs.hyperprop.com/indicators)), testé hors plateforme
> (26 groupes de tests), PAS ENCORE exécuté sur votre terminal.** Je n'y ai pas accès : le
> [protocole de validation](docs/PROTOCOLE_VALIDATION.md) liste ce qu'il faut vérifier.
>
> Aucun ordre n'est passé, aucune API externe, aucune licence. Cet indicateur **dessine** : il ne
> donne ni signal BUY / SELL ni objectif, et ne prédit rien. Pour les signaux, voir
> [ILIAN VWAP Mean Reversion PRO](../IlianVwapMeanReversionPro/README.md).

![Aperçu simulé : profil de volume, POC, VWAP et zones Supply / Demand](docs/apercu_simule_market_map.png)

*Aperçu **simulé** : dessin de la vraie sortie de `compute()` sur des bougies NQ 5 min synthétiques
arrêtées à 14:00 New York, pas une capture d'Hyperprop (polices, marges et position exacte des
étiquettes y seront différentes).*

## 1. De la photo au script

| Sur votre photo | Dans le script |
|---|---|
| Barres de volume à gauche, zone rose | **Profil de séance** : une barre par ligne de prix, largeur proportionnelle au volume ; **Value Area** (70 % du volume) en rose, ligne du POC en rose plus vif ; autres lignes en gris |
| Ligne en tirets « POC 21,602.75 » | **POC** = ligne de prix la plus échangée de la séance : ligne en tirets blancs depuis l'ouverture de la séance + étiquette de prix à droite |
| Ligne rose « VWAP 21,553.75 » | **VWAP de séance** pondérée par le volume (prix hlc3), ligne rose, raccord pointillé et étiquette de prix à droite |
| Boîtes « Supply » / « Demand » | **Zones sur pivots pondérés par le volume** (section 5) : Supply en rose, Demand en gris, avec le volume relatif du pivot |
| Seconde ligne rose montante | **Non reproduite** (décision prise avec vous) |

Je ne connais pas l'algorithme exact de l'indicateur de zones de votre photo : j'ai reproduit
**l'apparence** et choisi une règle de zones **objective et vérifiable** (section 5), pas copié un
algorithme inconnu.

## 2. Fichiers

| Fichier | Rôle |
|---|---|
| [`ilian_market_map_pro.js`](ilian_market_map_pro.js) | **L'indicateur à coller dans Hyperprop** (51 réglages) |
| [`docs/DOCUMENTATION_TECHNIQUE.md`](docs/DOCUMENTATION_TECHNIQUE.md) | Toutes les formules et règles, pour vérifier chaque chiffre affiché |
| [`docs/PROTOCOLE_VALIDATION.md`](docs/PROTOCOLE_VALIDATION.md) | Vérifications à faire sur votre terminal |
| [`tests/test_market_map_pro.js`](tests/test_market_map_pro.js) | Tests hors plateforme (Node 18+, aucune dépendance) : `node tests/test_market_map_pro.js` |

## 3. Installation (5 minutes)

1. Terminal web Hyperprop : **Indicators → My scripts → Create script**.
2. Effacer le modèle, coller **tout** le contenu de `ilian_market_map_pro.js`.
3. Choisir **Overlay** (le script se dessine sur le graphique des prix).
4. Nommer le script `ILIAN MARKET MAP PRO`, puis **Save & add to chart** sur NQ, MNQ, GC ou MGC en
   **1 min** ou **5 min**.

Un réglage invalide ou des bougies sans volume arrêtent le script avec un message rouge qui commence
par `ILIAN MARKET MAP :` : il ne trace jamais de valeurs fausses.

## 4. Configurer le graphique comme la photo

1. Graphique **NQ 5 min** (ou MNQ), historique d'au moins 2 jours. Par défaut, tout est déjà réglé
   pour la photo : séance **RTH** (09:30 → 16:00 New York), profil de **1 séance**, **VWAP rose**,
   **POC en tirets blancs**, **2 zones par côté**.
2. **Avec VWAP Mean Reversion PRO sur le même graphique** (pour garder ses signaux) :
   - dans `ILIAN VWAP MR PRO`, **VWAP · Session = RTH** : les deux indicateurs doivent utiliser la
     même séance, sinon deux VWAP différentes se superposent ;
   - décocher **VWAP · Afficher la VWAP** dans `ILIAN VWAP MR PRO` : Market Map dessine déjà la VWAP ;
   - pour un écran aussi épuré que la photo, décocher aussi **Bandes ±1 · Afficher**, **Bandes ±2 ·
     Afficher** et **Bandes ±3 · Afficher** (les signaux et leurs niveaux restent actifs).
3. Les couleurs de fond, de bougies et la grille sont des réglages du **terminal**, pas du script.

Ce que le script ne peut pas faire (limites documentées d'Hyperprop) : colorer les bougies, remplir
l'espace entre deux courbes, envoyer une alerte. Il ne lit pas non plus le delta (pas de bid / ask).

## 5. Comment les éléments sont calculés

**Séance.** VWAP et profil partagent la même séance : **RTH** 09:30 → 16:00 heure de New York (par
défaut), **CME Globex** 18:00 → 17:00, ou fenêtre libre. L'heure d'été / d'hiver est gérée dans le
script, sans dépendre de l'ordinateur.

**VWAP.** Σ(prix × volume) / Σ(volume) depuis l'ouverture de la séance, prix = (H + B + C) / 3 par
défaut. Elle repart de zéro à chaque séance et n'est jamais tracée entre deux séances.

**Profil.** Lignes de prix de hauteur fixe (par défaut **auto** : NQ 2,5 pts en 1 min et 5 pts en
5 min, GC 0,5 puis 1 pt). Le volume d'une bougie est réparti **au prorata de la hauteur de sa
bougie** couverte par chaque ligne (« uniforme ») ou versé au prix typique. **POC** = ligne la plus
fournie (la plus basse en cas d'égalité), prix arrondi au tick. **Value Area** = méthode Market
Profile : on part du POC et on ajoute, de chaque côté, la paire de lignes la plus fournie jusqu'à
70 % du volume. Le profil part de la **première bougie de la séance** et s'étend vers la droite sur
30 bougies au maximum (la ligne du POC).

**Zones Supply / Demand (pivots pondérés par le volume).** Une seule règle, écrite avec un sens
d = +1 (Supply) / −1 (Demand) : Demand est le **miroir exact** de Supply.

1. **Pivot** : plus haut (Supply) strictement supérieur aux 8 bougies précédentes et au moins égal
   aux 4 suivantes. Il n'est donc **connu qu'à la 4e bougie après lui**.
2. **Poids du volume** : volume moyen de la fenêtre du pivot (8 avant, 4 après) ÷ volume moyen des
   20 bougies précédentes. En dessous de **1,2×**, le pivot est ignoré. Le rapport est affiché dans
   l'étiquette (`Supply 1.4×`).
3. **Bords** : bord extérieur = extrême du pivot ; bord intérieur = haut des corps de bougie autour
   du pivot (2 de chaque côté) **pondéré par leur volume**, avec une épaisseur bornée entre
   0,3 et 1,5 ATR(14), arrondie au tick.
4. **Vie** : dessinée **à partir de la bougie qui confirme le pivot** (jamais rétroactivement), puis
   terminée quand une **clôture** dépasse le bord extérieur, après 300 bougies, ou quand une zone
   voisine plus fournie la remplace. Les zones terminées disparaissent (affichables en option).
5. Seules les **2 plus récentes zones actives par côté** sont affichées.

## 6. Pas de repaint, séance en cours

- Les zones n'utilisent que des **bougies closes** : la bougie en cours ne crée et ne casse jamais
  une zone. Une zone affichée n'est jamais effacée parce qu'une bougie future « change » le passé :
  elle ne peut que se terminer, à une bougie précise (test : coupe de l'historique à une vingtaine d'endroits,
  zones identiques).
- La **VWAP, le profil, le POC et la Value Area de la séance en cours sont « en développement »** :
  ils bougent à chaque nouvelle bougie, par nature (le profil d'une séance n'est complet qu'à sa
  fin). Les profils des séances **terminées** ne changent plus.
- Le profil d'une séance **incomplète au début de l'historique** (graphique chargé en milieu de
  séance) est masqué, comme sa VWAP ; il se démasque dans les réglages.

## 7. Limites

- **Globex** : le profil part de 18:00 et sa première barre peut être hors écran en 1 min ; la séance
  **RTH** est le réglage de référence pour lire le profil comme sur la photo.
- Le profil est limité à **200 lignes** (la hauteur de ligne double automatiquement si besoin) et
  les boîtes à 2 000 au total chez Hyperprop : les sorties NQ / GC en 1 et 5 min restent très en
  dessous (moins de 340 boîtes dans les tests).
- **Delta, bid / ask, footprint** : indisponibles dans Hyperprop, jamais simulés.
- L'**épaisseur et l'ancrage exacts** des textes de boîte dépendent du rendu d'Hyperprop.
- Aucun réglage n'est « optimisé » : pivots 8 / 4, volume 1,2×, épaisseur 0,3–1,5 ATR sont des
  valeurs de départ lisibles ; ajustez-les à l'œil sur NQ **et** sur GC.

## 8. Réglages (51)

Groupés par préfixe dans la fenêtre de réglages d'Hyperprop.

| Réglage | Défaut | Bornes / choix |
|---|---|---|
| Session · Type | RTH | RTH 09:30 → 16:00 / CME Globex 18:00 → 17:00 / Fenêtre libre |
| Session · Début de la fenêtre libre (HH:MM New York) | 08:20 | |
| Session · Fin de la fenêtre libre (HH:MM New York) | 13:30 | |
| Session · Masquer la session incomplète du début | oui | |
| Session · Couper la VWAP entre deux sessions | oui | |
| Session · Dernière bougie | en cours | en cours (recommandé) / close dès que son heure de fin est passée |
| Session · Taille du tick (si le graphique ne la donne pas) | 0.25 | 0,000001 – 100 000 |
| VWAP · Afficher | oui | |
| VWAP · Prix retenu par bougie | (H + B + C) / 3 | (H + B + C) / 3, (O + H + B + C) / 4, (H + B) / 2, clôture |
| VWAP · Couleur | #E91E63 | |
| VWAP · Épaisseur | 2 | 1 – 8 |
| VWAP · Étiquette de prix à droite | oui | |
| Profil · Afficher | oui | |
| Profil · Séances affichées | 1 | 1 – 5 |
| Profil · Hauteur d'une ligne (ticks, 0 = auto selon l'instrument) | 0 | 0 – 1000 |
| Profil · Largeur maximale (bougies) | 30 | 1 – 500 |
| Profil · Répartition du volume | uniforme | uniforme du plus bas au plus haut / tout au prix typique |
| Profil · Value Area (% du volume) | 70 | 1 – 100 |
| Profil · Couleur des lignes | gris translucide | |
| Profil · Couleur de la Value Area | rose translucide | |
| Profil · Couleur de la ligne du POC | rose vif | |
| POC · Afficher la ligne | oui | |
| POC · Couleur | #FFFFFF | |
| POC · Épaisseur | 1 | 1 – 8 |
| POC · Style | tirets | tirets / pointillés / continue |
| POC · Étiquette de prix à droite | oui | |
| Value Area · Afficher VAH et VAL | non | |
| Value Area · Couleur des lignes | rose | |
| Zones · Afficher | oui | |
| Zones · Pivot : bougies à gauche | 8 | 1 – 100 |
| Zones · Pivot : bougies à droite | 4 | 1 – 50 |
| Zones · Volume : moyenne de référence (bougies) | 20 | 1 – 500 |
| Zones · Volume relatif minimum du pivot (0 = aucun filtre) | 1,2 | 0 – 20 |
| Zones · Période ATR | 14 | 1 – 500 |
| Zones · Épaisseur : bougies autour du pivot | 2 | 0 – 50 (plafonné aux bougies du pivot) |
| Zones · Épaisseur minimale (multiple de l'ATR) | 0,3 | 0 – 20 |
| Zones · Épaisseur maximale (multiple de l'ATR) | 1,5 | 0,05 – 20 |
| Zones · Zone cassée par | une clôture | une clôture / une mèche au-delà du bord extérieur |
| Zones · Durée de vie maximale (bougies) | 300 | 1 – 100 000 |
| Zones · Nombre affiché par côté | 2 | 1 – 10 |
| Zones · Afficher aussi les zones terminées | non | cassées, expirées, remplacées (100 au maximum, estompées) |
| Zones · Afficher le volume relatif dans l'étiquette | oui | |
| Zones · Supply : fond / bord | rose translucide | |
| Zones · Demand : fond / bord | gris translucide | |
| Zones · Couleur du texte | #F8BBD0 | |
| Affichage · Prolonger zones et niveaux à droite (bougies) | 10 | 0 – 200 |
| Affichage · Taille des étiquettes (px) | 11 | 7 – 24 |
| Affichage · Tableau récapitulatif | non | session, VWAP, POC, VAH / VAL, dernières zones |
| Affichage · Position du tableau | en haut à gauche | 4 coins |

## 9. Relation avec les autres indicateurs ILIAN

- **ILIAN VWAP Mean Reversion PRO** ([`../IlianVwapMeanReversionPro/`](../IlianVwapMeanReversionPro/README.md)) :
  signaux BUY / SELL, objectifs, score /100. Market Map est son **complément visuel** : même moteur de
  VWAP, de sessions et d'ATR (fonctions reprises à l'identique), à utiliser avec la **même session**.
- **ILIAN Volume Profile PRO** ([`../IlianVolumeProfilePro/`](../IlianVolumeProfilePro/README.md)) :
  profil et niveaux (HVN, LVN, POC nus, réactions) sur plusieurs jours. Market Map ne garde que le
  profil de séance dessiné comme sur votre photo.
