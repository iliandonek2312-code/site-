# Élancée : boutique Shopify

Boutique premium de coffrets Pilates ton sur ton, marché français. Ce dossier documente le thème construit le 30/11/2026 sur la boutique `q1a1ri-pj.myshopify.com`.

- Thème en ligne : **« Élancée »** (`gid://shopify/OnlineStoreTheme/213322531158`), la V2 publiée le 02/12/2026, basée sur Horizon 4.5.0.
- Thème précédent : « Élancée — version 30/11 (avant V2) » (`213193130326`), restaurable.
- Versions précédentes conservées : « Élancée — version précédente (30/11) » (`213165277526`), « Élancée — sauvegarde 30/11 avant refonte corrective » (`213186609494`), Horizon « pilatease » (`213140144470`).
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
| `snippets/product-media-gallery-content.liquid` + `snippets/el-media-fallback.liquid` | Quand la variante choisie n'a pas de photo (Crème aujourd'hui), la galerie affiche un aplat de sa teinte avec « Photo de ce coloris à venir ». Horizon affichait la photo du coffret Cacao. |
| `blocks/product-inventory.liquid` | Stock honnête : « Disponible à la commande » si le stock n'est pas suivi, « En cours de réassort, commande possible » si la vente continue à stock nul. Horizon affichait « En stock » dans les deux cas. |
| `locales/fr.json`, `locales/en.default.json` | Deux traductions pour ces états. |
| `config/settings_schema.json` | Groupe « Élancée » (nuancier). |

## Gabarits

| Gabarit | Contenu |
| --- | --- |
| Accueil (`index.json`) | Hero, coloris, produit phare, bénéfices, manifeste, cadeau, dans le coffret, avis, engagements, FAQ |
| Produit (`product.json`) | Galerie liée aux variantes, H1, prix TTC, accroche, pastilles, stock, quantité, ajout au panier, paiement accéléré, réassurance, description ; puis Dans le coffret, avis, engagements, FAQ produit. Section « Pour compléter votre pratique » désactivée tant qu'il n'existe pas d'autres produits. |
| Collection (`collection.json`) | Titre et description, grille des coloris, bénéfices. La grille produits Horizon est désactivée (un seul produit) et réactivable. |
| Page FAQ (`page.faq.json`) | FAQ complète en 4 catégories, H1, données structurées. Les questions se modifient dans l'éditeur de thème. |
| Page Notre univers (`page.univers.json`) | Texte de la page, galerie lifestyle, coloris |
| Contact (`page.contact.json`) | Formulaire Shopify, bouton « Envoyer » |
| Pied de page (`footer-group.json`) | Lettre d'information, logo, menus Aide et Informations légales, contact, copyright, liens sociaux (vides tant qu'ils ne sont pas renseignés) |

## Tests réalisés (30/11/2026)

Captures du thème non publié, ordinateur (1440 px) et mobile (390 px) :

- Accueil, fiche produit (Cacao, Sauge, Crème), collection, FAQ, Notre univers, contact : rendu sans erreur.
- Pastilles : la sélection Sauge met à jour photo, nom du coloris et lien ; Crème affiche l'aplat honnête.
- Stock : « Disponible à la commande » (stock non suivi).
- Données structurées : Product (Horizon), Organization (en-tête), FAQPage (sections FAQ).
- Non testé faute d'accès : ajout au panier, panier latéral et paiement en conditions réelles. La boutique est protégée par mot de passe pendant l'essai. Ces fonctions sont celles d'Horizon, inchangées. À tester via « Aperçu » du thème : ajouter un coffret, modifier la quantité dans le panier latéral, supprimer, aller au paiement.

Erreur corrigée en cours de route : un jeton `{prix}` placé dans une balise `{{ … }}` fermait la balise Liquid trop tôt et bloquait l'accueil. Les remplacements `{prix}` passent désormais par un `assign`.

## Données boutique modifiées (avec votre validation à chaque appel)

- 7 visuels v2 associés au produit et chacun à sa variante (texte alternatif descriptif). Crème sans visuel.
- Menu principal : Les coffrets, Notre univers, FAQ, Contact.
- Menu « Aide » (pied de page) : Livraison, Retours, Suivi de commande, FAQ, Contact.
- Nouveau menu « Informations légales » : CGV, Mentions légales, Confidentialité.
- Nouvelle page « Suivi de commande ».
- Titre et méta-description SEO de la collection « Coffrets Pilates ».
- Pages FAQ et Notre histoire reliées à leurs nouveaux gabarits (`faq`, `univers`). Le thème en ligne, qui n'a pas ces gabarits, utilise automatiquement le gabarit de page standard.

## Refonte corrective (30/11/2026, après l'audit)

Sauvegarde préalable : thème « Élancée — sauvegarde 30/11 avant refonte corrective » (copie restaurable du thème Élancée avant ces changements). Le thème publié (Horizon « pilatease ») n'a pas été modifié.

| Chantier | Fait | Où |
| --- | --- | --- |
| Accueil | Structure ramenée à un seul sélecteur de coloris : hero (H1 « Le coffret Pilates, ton sur ton. », sans pastilles), concept, 8 coloris, contenu, bénéfices différenciants, mise en situation, livraison et garanties, marque, avis (invisible tant que vide), FAQ. Section « produit phare » retirée. | `templates/index.json`, `sections/el-hero.liquid` (réglage « Destination du bouton ») |
| Visuels générés | Mention « Visuels d'illustration, photographies du produit à venir » sur le hero, la grille, « Dans le coffret », la section cadeau et sous la galerie produit. Textes alternatifs commençant par « Illustration du coffret… ». À vider dans Réglages du thème > Élancée > Visuels quand les vraies photos sont en ligne. | `snippets/el-visual-notice.liquid` |
| Fiche produit | Titre « Coffret Pilates Élancée, 5 accessoires assortis ». Les « [À COMPLÉTER] » visibles sont retirés de la description : les caractéristiques et les informations de sécurité (fabricant, personne responsable UE, avertissements) deviennent 8 métachamps produit, affichés seulement s'ils sont remplis. | `blocks/el-caracteristiques.liquid`, Admin > Produit > Métachamps |
| Navigation | Menu « Notre histoire » (même nom que la page et l'URL). | Menu principal |
| SEO | Titre et méta-description de l'accueil réglables dans le thème (Réglages du thème > Élancée), sans le suffixe « Ma boutique 5 ». | `snippets/meta-tags.liquid` |
| Brief photo | Liste de 44 prises de vue, 3 vidéos, spécifications. | Document « Brief photo et vidéo Élancée » |

## V2 (publiée le 02/12/2026)

Thème **« Élancée »** (`gid://shopify/OnlineStoreTheme/213322531158`), d'abord préparé sous le nom « Élancée V2 (travail) ». Suivi détaillé : document « Élancée V2 — mise à niveau face à BALA ».

| Ajout | Fichier | État |
| --- | --- | --- |
| Offres Duo (Classique, Mix & Match, un pour vous et un à offrir, Premium masqué sans accessoire) : deux coloris indépendants, total, ajout des deux coffrets au panier | `sections/el-duo.liquid` ; accueil, fiche produit, gabarit `page.duo` | Actif : prix 89,90 €, remise automatique –10 % dès 2 coffrets, page « Offres Duo » publiée |
| Cartes cadeaux : étapes, conditions, durée de validité (masquée tant qu'elle est vide), carte dessinée aux couleurs Élancée | `sections/el-carte-cadeau.liquid` ; gabarits `page.cartes-cadeaux` et `product.carte-cadeau` (formulaire destinataire natif) | Gabarits prêts ; produit et page à créer |
| Conseils d'utilisation avec emplacement photo ou vidéo | `sections/el-conseils.liquid` | Sur la fiche produit V2 |
| Mot cadeau dans le panier (attribut « Mot cadeau ») | `snippets/el-gift-note.liquid`, Réglages du thème > Élancée | Désactivé jusqu'à confirmation du fournisseur |
| Pas de texte « photo à venir » sur une carte cadeau | `snippets/product-media-gallery-content.liquid` | Fait |

Créés le 02/12 avec validation : prix 89,90 €, remise duo, page « Offres Duo », page « Cartes cadeaux » (brouillon), « Menu principal V2 » (branché sur le thème V2). Reste : activer les cartes cadeaux dans l'admin (préalable exigé par Shopify), puis créer le produit carte cadeau.

Corrections après l'audit du 02/12 (publiées) : annonce à deux messages dont « Offre Duo : –10 % dès 2 coffrets » ; lien Offre Duo sous le prix (`templates/product.json`, bloc `pd_duo_hint`) ; rappel duo dans le panier (`snippets/el-cart-duo.liquid`, Réglages du thème > Élancée > Offre Duo au panier) ; section Duo sur la collection ; colonne « Boutique » au pied de page (menu `footer-boutique`), quatre colonnes.

## Installation et publication

1. Ouvrir Admin > Boutique en ligne > Thèmes, trouver « Copie de Élancée — refonte ».
2. Cliquer « Personnaliser » pour vérifier chaque page dans l'éditeur.
3. Traiter les points bloquants de [`A-COMPLETER.md`](A-COMPLETER.md).
4. « Publier » le thème. Horizon reste disponible dans la bibliothèque pour revenir en arrière.

Pour une copie locale : Admin > Thèmes > « … » > Télécharger le fichier du thème (zip complet), ou `shopify theme pull --theme 213165277526` avec Shopify CLI.
