# Élancée : boutique Shopify

Boutique premium de coffrets Pilates ton sur ton, marché français. Ce dossier documente le thème construit le 30/11/2026 sur la boutique `q1a1ri-pj.myshopify.com`.

- Thème de travail : **« Copie de Élancée — refonte »** (`gid://shopify/OnlineStoreTheme/213165277526`), basé sur Horizon 4.5.0, **non publié**.
- Thème en ligne : Horizon (inchangé).
- Charte de référence : artifact « Élancée — charte de marque ».

Documents associés :

- [`INVENTAIRE-VISUELS.md`](INVENTAIRE-VISUELS.md) : classement des visuels, emplacement de chacun, visuels manquants.
- [`A-COMPLETER.md`](A-COMPLETER.md) : ce qu'il reste à configurer avant de vendre.

## Pourquoi Horizon comme socle

Horizon (thème officiel Shopify) apporte le panier latéral AJAX, la recherche prédictive, les variantes dynamiques, le paiement accéléré, l'accessibilité et les performances. La couche Élancée remplace tout ce qui porte l'identité : sections sur mesure, nuancier, icônes, typographie, couleurs, textes. Le panier et le tunnel d'achat restent ceux de Shopify, donc fiables et maintenus.

## Système graphique

| Élément | Valeur |
| --- | --- |
| Fond | Lait `#F6F1EB` |
| Texte, logo, boutons | Cacao `#3B2820` |
| Texte secondaire | Cacao doux `#6E5A50` |
| Filets, bordures | Grès `#CDBBA7` |
| Fonds secondaires | Lin `#ECE3D8` |
| Accent | Poudre `#E6BDBE` (jamais en texte) |
| Titres | Bodoni Moda 400 |
| Texte, boutons, prix | Manrope 400/500 |
| Rayons | 6 px champs, 16 px images et cartes, pilule pour boutons et pastilles |

Les huit teintes du nuancier ne servent qu'à représenter les coffrets. Elles sont réglables dans **Éditeur de thème > Paramètres du thème > Élancée > Coloris** (une ligne « Nom : #couleur » par coloris, nom identique à la valeur de l'option Couleur du produit).

## Sections sur mesure

Toutes sont dans l'éditeur de thème, avec textes, images et liens modifiables.

| Section | Fichier | Rôle |
| --- | --- | --- |
| Hero ton sur ton | `sections/el-hero.liquid` | H1, sous-titre, pastilles qui changent la teinte du fond, la photo et le lien du bouton. Un bloc par coloris. `{prix}` dans la note = prix réel. Composition mobile dédiée (titre, image 4:5, pastilles, bouton pleine largeur). |
| Grille des coloris | `sections/el-coloris.liquid` + `snippets/el-coloris-card.liquid` | Une carte par variante, générée depuis le produit Shopify : photo liée à la variante, pastille, nom, lien direct vers la variante. Sans photo : aplat de la teinte + monogramme (jamais la photo d'un autre coloris). Carrousel à défilement sur mobile. |
| Produit phare | section Horizon « Informations produit en vedette » | Galerie liée aux variantes, prix dynamique, pastilles, stock réel, quantité, ajout au panier AJAX, paiement accéléré. |
| Bénéfices | `sections/el-benefices.liquid` | 6 bénéfices vérifiés, icônes Élancée au trait. |
| Manifeste / Le cadeau qu'on garde | `el-manifeste`, `el-cadeau` | Storytelling et photo lifestyle. |
| Dans le coffret | `sections/el-coffret.liquid` | Photo du coffret ouvert + liste des accessoires réels, gros plan facultatif par accessoire. |
| Avis clients | `sections/el-avis.liquid` | Avis saisis à la main ou bloc d'application d'avis. **Invisible tant qu'il est vide.** Mention d'origine des avis prévue. |
| Galerie lifestyle | `sections/el-galerie.liquid` | Grille éditoriale 12 colonnes, blocs image et texte. |
| Engagements | `sections/el-engagements.liquid` | Réassurance (livraison, retours, paiement, prix). |
| FAQ | `sections/el-faq.liquid` | Accordéons accessibles, catégories, données structurées FAQPage, titre H1 ou H2. |
| Réassurance (bloc) | `blocks/el-reassurance.liquid` | Encadré livraison / retours / paiement dans la fiche produit. |

Utilitaires : `snippets/el-base.liquid` (largeur, titres, boutons), `snippets/el-icon.liquid` (13 icônes au trait 1,5 px), `snippets/el-swatch-hex.liquid` (lecture du nuancier).

## Modifications du code Horizon

| Fichier | Changement |
| --- | --- |
| `snippets/variant-main-picker.liquid` | Affiche des pastilles de couleur quand l'option a des teintes dans le nuancier, même sans pastilles natives Shopify. |
| `snippets/swatch.liquid` | Paramètre `fallback_color` (couleur du nuancier). |
| `blocks/product-inventory.liquid` | Stock honnête : « Disponible à la commande » si le stock n'est pas suivi, « En cours de réassort, commande possible » si la vente continue à stock nul. Horizon affichait « En stock » dans les deux cas. |
| `locales/fr.json`, `locales/en.default.json` | Deux traductions pour ces états. |
| `config/settings_schema.json` | Groupe « Élancée » (nuancier). |

## Données boutique modifiées (avec votre validation à chaque appel)

- 7 visuels v2 associés au produit et chacun à sa variante (texte alternatif descriptif). Crème sans visuel.
- Menu principal : Les coffrets, Notre univers, FAQ, Contact.
- Menu « Aide » (pied de page) : Livraison, Retours, Suivi de commande, FAQ, Contact.
- Nouveau menu « Informations légales » : CGV, Mentions légales, Confidentialité.
- Nouvelle page « Suivi de commande ».
- Titre et méta-description SEO de la collection « Coffrets Pilates ».

## Installation et publication

1. Ouvrir Admin > Boutique en ligne > Thèmes, trouver « Copie de Élancée — refonte ».
2. Cliquer « Personnaliser » pour vérifier chaque page dans l'éditeur.
3. Traiter les points bloquants de [`A-COMPLETER.md`](A-COMPLETER.md).
4. « Publier » le thème. Horizon reste disponible dans la bibliothèque pour revenir en arrière.

Pour une copie locale : Admin > Thèmes > « … » > Télécharger le fichier du thème (zip complet), ou `shopify theme pull --theme 213165277526` avec Shopify CLI.
