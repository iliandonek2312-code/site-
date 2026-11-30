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
