# Élancée : inventaire des ressources visuelles

Audit du 30/11/2026. Sources examinées :

- Charte de marque (artifact « Élancée — charte de marque ») : logos, palette, typographies, règles.
- Lien ChatGPT « Kit visuel ÉLANCÉE bien-être » : **inaccessible** (page de connexion, aucune image récupérable). Les images ont été retrouvées dans les Fichiers Shopify de la boutique.
- Fichiers Shopify (Contenu > Fichiers) : 22 images.

## 1. Logo et identité visuelle

| Fichier Shopify | Format | Usage dans le thème |
| --- | --- | --- |
| `elancee-logo-principal-cacao.png` | 2400×816, fond transparent | Logo du header (réglage global `logo`) |
| `elancee-logo-principal-lait.png` | 2400×816, fond transparent | Logo inversé (fonds foncés, `logo_inverse`) |
| `elancee-logo-secondaire-cacao.png` | 2000×1485 | Page Notre histoire, cartes, packaging |
| `elancee-favicon.png` | 512×512 | Favicon (réglage global `favicon`) |
| Charte : SVG principal, secondaire, monogramme, PDF imprimeur | vectoriel | À conserver pour l'imprimeur du coffret |

Logo **officiel** : capitales Bodoni espacées, les accents remplacés par « le trait » (diagonale fine). Il est le seul utilisé dans l'interface.

Fichiers hérités d'une ancienne marque (`pilatease-logo-*.png`, `pilatease-favicon.png`) : **non utilisés**. À supprimer des Fichiers après validation.

## 2. Packshots et coffrets ouverts

Tous les visuels de coffrets sont des **rendus générés** (pas des photographies), au format portrait 848×1264 px (JPEG malgré l'extension `.png`).

### Série v2 (fidèle au contenu décrit dans la charte)

Coffret rigide à rabat ouvert, anneau de prise triangulaire, chaussettes, balle, bandes, poids, calage blanc.

| Fichier | Coloris | Emplacement |
| --- | --- | --- |
| `elancee-coffret-cacao-v2.png` | Cacao | Média produit lié à la variante Cacao (image principale), hero, grille des coloris |
| `elancee-coffret-rose-poudre-v2.png` | Rose poudré | Média produit + variante, hero, grille |
| `elancee-coffret-gris-perle-v2.png` | Gris perle | Média produit + variante, hero, grille |
| `elancee-coffret-noir-v2.png` | Noir | Média produit + variante, hero, grille |
| `elancee-coffret-sable-v2.png` | Sable | Média produit + variante, hero, grille |
| `elancee-coffret-sauge-v2.png` | Sauge | Média produit + variante, hero, grille |
| `elancee-coffret-bordeaux-v2.png` | Bordeaux | Média produit + variante, hero, grille |
| `elancee-coffret-creme-v2.jpg` | Crème | Ajouté le 30/11 : **recoloration de l'illustration Sable v2** vers la teinte Crème du nuancier (#EFE6D8), même cadrage et même contenu. Média produit lié à la variante Crème, grille, hero. Comme les autres, signalé « Visuels d'illustration » ; à remplacer en priorité par une vraie photo. |

### Série v1 (non utilisée sur la fiche produit)

`elancee-coffret-{cacao,creme,rose-poudre,gris-perle,noir,sable,sauge,bordeaux}.png` : coffret à couvercle séparé et **anneau rond**, alors que la charte décrit un anneau triangulaire et un rabat aimanté. Contenu non conforme : **à ne pas utiliser comme photo produit**.

## 3. Lifestyle

| Fichier | Sujet | Emplacement |
| --- | --- | --- |
| `elancee-coffret-cadeau.png` | Mains ouvrant un coffret rose sur une table en bois | Section « Le cadeau qu'on garde » (accueil). Non utilisé sur la fiche produit : le couvercle séparé et le papier de soie ne correspondent pas au coffret à rabat. |

## 4. Points d'attention sur les rendus

1. **Logo sur les couvercles** : les rendus montrent « ÉLANCÉE » avec des accents classiques, pas le logo officiel à « trait ». À corriger sur les vraies photos.
2. **Rendus, pas photos** : la charte (§2 et §6.7) demande de vraies photos. Avant de vendre, remplacer chaque rendu par une photo du coffret réel (fond de sa couleur, lumière du jour) pour que la fiche produit montre exactement ce que la cliente reçoit.
3. **Résolution** : 848×1264 px suffit pour l'affichage, un peu juste pour le zoom. Viser 2000 px minimum sur le grand côté pour les photos définitives. Shopify sert automatiquement du WebP/AVIF redimensionné : déposer les originaux en JPEG ou PNG haute qualité.

## 5. Visuels manquants (à produire)

| Catégorie | Besoin | Emplacement prévu |
| --- | --- | --- |
| Photo Crème | Coffret Crème réel (l'image actuelle est une recoloration de l'illustration Sable) | Variante Crème, grille, hero |
| Packshots fermés | Coffret fermé de face, 8 coloris | 2e image de chaque variante |
| Gros plans | Balle, chaussettes, anneau, bandes, poids | Section « Dans le coffret » (un réglage image par accessoire), galerie produit |
| Lifestyle | Mains qui sortent un accessoire, séance sur tapis dans un intérieur clair | Section « Galerie lifestyle », page Notre univers |
| Bannière hero dédiée | Composition large 16:9 (desktop) et 4:5 (mobile) | Hero (un réglage image par coloris) |
| Réseaux sociaux | Carré 1080×1080 et vertical 1080×1920 | Hors site |
| Icônes | Fournies dans le thème (SVG au trait 1,5 px, couleur cacao) | Bénéfices, engagements |
