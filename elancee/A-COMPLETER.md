# Élancée : éléments restant à configurer avant le lancement

Liste établie le 30/11/2026. Rien n'a été publié : le thème « Copie de Élancée — refonte » reste non publié jusqu'à votre validation.

## Bloquant pour vendre

| # | Élément | Où | Pourquoi |
| --- | --- | --- | --- |
| 1 | Choisir un forfait Shopify | Admin > Paramètres > Forfait | La boutique est en période d'essai : impossible d'encaisser sans forfait. |
| 2 | Renommer la boutique « Ma boutique 5 » en « Élancée » | Admin > Paramètres > Détails de la boutique | Le nom apparaît dans le pied de page, le titre des pages, les e-mails, le checkout et les données structurées. Non modifiable par l'API. |
| 3 | Format des prix français | Admin > Paramètres > Général > Devise > Modifier le formatage : « {{amount_with_comma_separator}} € » (et « {{amount_with_comma_separator}} € EUR ») | Le site affiche aujourd'hui « €39,99 » au lieu de « 39,99 € ». Non modifiable par l'API. |
| 4 | Mentions légales, CGV, confidentialité | Admin > Contenu > Pages | Champs `[À COMPLÉTER]` : raison sociale, SIRET, adresse, e-mail, TVA, directeur de publication, médiateur, durées de conservation, cookies. Faire valider par un professionnel. |
| 5 | Politique de livraison | Page « Livraison » | Délais de préparation et de livraison à renseigner (aucun délai n'est configuré dans Shopify, le site n'en invente aucun). Les tarifs vérifiés : France, Standard 7,99 €, offerte dès 65 €, Express 10,99 €. |
| 6 | Politique de retour | Page « Retours et remboursements » | Adresse de retour et prise en charge des frais. |
| 7 | Caractéristiques produit | Fiche produit > Description | Poids des poids de poignet, diamètre de la balle, tailles des chaussettes, matières, dimensions du coffret (actuellement `[À COMPLÉTER]`, visibles sur la fiche). |
| 8 | Vraies photos | Voir `INVENTAIRE-VISUELS.md` | Les visuels actuels sont des rendus générés, logo non conforme sur le couvercle, aucun visuel fidèle pour la Crème. |
| 9 | Suivi du stock | Admin > Produits > Le Coffret Élancée > chaque variante > Suivre la quantité | Le stock n'est pas suivi : le site affiche honnêtement « Disponible à la commande » au lieu de « En stock ». Dès que les quantités sont suivies, l'indicateur affiche le vrai stock. |

## Recommandé

| # | Élément | Où |
| --- | --- | --- |
| 10 | Titre et méta-description de la page d'accueil | Admin > Boutique en ligne > Préférences. Proposition : « Élancée, coffret Pilates à la maison en 8 coloris ton sur ton » / « Cinq accessoires de Pilates assortis dans un coffret rigide : poids de poignet, bandes, balle souple, chaussettes antidérapantes et anneau. Huit coloris, 39,99 € TTC. » |
| 11 | Image de partage (Open Graph) | Même page Préférences : utiliser un visuel 1200×628 |
| 12 | Réseaux sociaux | Éditeur de thème > Pied de page > Liens sociaux : saisir les vrais comptes (les liens génériques vers facebook.com etc. ont été retirés) |
| 13 | Avis clients | Installer une application d'avis (ex. Judge.me ou Shopify Product Reviews) puis ajouter son bloc dans la section « Avis clients », ou saisir les vrais avis reçus. La section reste invisible tant qu'elle est vide. Ajouter la mention d'origine des avis (art. L111-7-2 Code de la consommation). |
| 14 | Produits complémentaires | Application Search & Discovery > Recommandations : la section « Vous aimerez aussi » de la fiche produit n'apparaît que lorsqu'il existe d'autres produits. |
| 15 | Domaine | Acheter et connecter elancee.fr (disponible au 30/11/2026 selon la charte) |
| 16 | Dépôt de marque | Recherche d'antériorité sur data.inpi.fr (classes 28, 25, 35) avant tout investissement |
| 17 | Fichiers hérités | Supprimer `pilatease-*.png` et la série v1 des Fichiers une fois les vraies photos en place |
| 18 | Tester le tunnel d'achat | Thème « Copie de Élancée — refonte » > Aperçu : ajouter un coffret, modifier la quantité dans le panier latéral, supprimer, aller jusqu'au paiement. Non testable de mon côté : la boutique est protégée par mot de passe. |
| 19 | Politiques Shopify | Admin > Paramètres > Politiques : la politique de confidentialité générée cite « Ma boutique 5 » et fait doublon avec la page « Politique de confidentialité ». Harmoniser (le checkout affiche les politiques Shopify). |
| 20 | Icônes de paiement | Une fois les moyens de paiement activés, ajouter le bloc « Icônes de paiement » dans la section « Liens » du pied de page (refusé dans la barre utilitaire). |
| 21 | Barre d'annonce | Elle affiche « 39,99 € TTC » en texte libre : à mettre à jour si le prix change (Éditeur > En-tête > Annonce). |
| 22 | Thèmes en double | « Élancée — refonte » est une version antérieure de la refonte : à supprimer après validation de « Copie de Élancée — refonte » (ou renommer celle-ci) |

## Mise à jour du 30/11/2026 (soir)

Fait, avec votre accord :

- Thème Élancée publié (le thème Horizon « pilatease » reste dans la bibliothèque, non publié ; sauvegarde « Élancée — sauvegarde 30/11 avant refonte corrective » disponible).
- Prix du coffret : 45,99 € TTC pour les 8 coloris, sans prix barré.
- Livraison Standard offerte en France (méthode à 0 €), Express 10,99 €. L'ancienne méthode « 7,99 €, offerte dès 65 € » est supprimée. Textes du site, page Livraison, FAQ et méta-description produit alignés.
- Lettre d'information : contrepartie « séances vidéo de Pilates à faire chez vous ». Ces vidéos doivent exister avant le premier envoi.
- Nom « Élancée » affiché partout sur le site (pied de page, onglets, logo, données structurées) via Réglages du thème > Élancée > Marque.
- Fichiers « pilatease » supprimés des Fichiers Shopify.

Reste à faire dans l'admin (impossible via l'API ou faute d'autorisation) :

- Paramètres > Détails de la boutique : nom « Élancée » (checkout, e-mails, factures).
- Paramètres > Général > Devise > Modifier le formatage : « {{amount_with_comma_separator}} € ».
- Paramètres > Politiques > Politique de confidentialité : remplacer « Ma boutique 5 » par « Élancée » (2 occurrences au début du texte) ; l'autorisation de modifier les politiques n'est pas accordée à la connexion utilisée.
- Paramètres > Forfait : choisir un forfait.

## Mise à jour du 30/11/2026 (suite de l'audit)

Fait :

- Visuel d'illustration Crème ajouté (recoloration de l'illustration Sable, même contenu).
- Visuels lifestyle : la recoloration de la scène « cadeau » a été testée puis écartée (le rose du coffret est trop proche de la peau et du bois, résultat taché ; la scène montre en outre un coffret à couvercle séparé, différent du produit). Il faut de vraies photos (voir le brief) ou de nouvelles illustrations générées à partir d'une consigne validée.
- Panier : message « Livraison Standard offerte en France » (Réglages du thème > Élancée > Message dans le panier).
- Image de partage par défaut pour les réseaux sociaux : logo secondaire Élancée.
- Collection : texte de référencement en trois paragraphes sous la grille.
- Pied de page : emplacement des icônes de paiement (elles s'afficheront une fois les moyens de paiement activés).
- Page « Notre histoire » : « une équipe qui répond » remplacé par « une réponse à chacune de vos questions ».
- Thème en ligne renommé « Élancée ».

À faire dans l'admin (opération bloquée pour la connexion utilisée) :

- Boutique en ligne > Collections > « Page d'accueil » : retirer la collection technique du canal Boutique en ligne (elle duplique « Coffrets Pilates » à l'adresse /collections/frontpage).

## Mise à jour du 02/12/2026 (V2)

Fait, avec votre accord :

- Prix du coffret : 89,90 € TTC pour les 8 coloris (calcul de marge dans le document de suivi V2 ; hypothèse d'achat d'environ 37 €, à confirmer avec le lien du coffret).
- Remise automatique « Offre Duo : –10 % dès 2 coffrets » (Admin > Réductions), affichée dans les sections Offres Duo du thème V2.
- Page « Offres Duo » publiée (gabarit `duo`) ; page « Cartes cadeaux » créée en brouillon (gabarit `cartes-cadeaux`).
- Menu « Menu principal V2 » (Accueil, Nos coffrets, Offres Duo, Notre univers), utilisé par le thème V2 seulement.
- Méta-description du coffret mise à jour (89,90 €).

À faire :

- Admin > Produits > Cartes cadeaux : activer les cartes cadeaux. Shopify refuse de créer le produit carte cadeau tant qu'elles ne sont pas activées. Ensuite : création de la carte 25, 50, 75, 100 €, publication de la page et ajout au menu.
- Durée de validité des cartes cadeaux, à afficher sur la page (Admin > Paramètres > Cartes cadeaux).
- Lien Alibaba du coffret et réponses du fournisseur (15 questions dans le document de suivi).
- Publication du thème « Élancée V2 (travail) ».
