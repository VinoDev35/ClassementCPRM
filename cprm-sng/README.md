# CPRM — Gestion des SnG

Mini-application locale en HTML, CSS et JavaScript natif.

## Lancement
Ouvrir le dossier dans VS Code et lancer `index.html` avec Live Server. Le chargement de `data/adherents.csv` nécessite un serveur local.

## Liste des adhérents
Modifier `data/adherents.csv`, dans un CSV à une seule colonne nommée `Name`. Tu peux le modifier avec Excel ou LibreOffice, puis l’enregistrer en CSV (UTF-8).

## Fonctions
- Sélection des joueurs par saisie avec suggestions : taper les premières lettres (accents et majuscules ignorés), flèches + Entrée pour choisir. Le champ suivant prend automatiquement le focus.
- Invités (non adhérents) : ajout depuis le panneau « Invités de la soirée » ou directement depuis un champ joueur, avec pseudo provisoire (Invité 1, Invité 2…) renommable partout en une fois. Exportés avec la mention « (invité) ».
- Génération aléatoire et ajout de tables manuelles.
- Affichage progressif du prochain siège disponible, jusqu'à 10 joueurs.
- Hitman choisi uniquement parmi les joueurs présents à la table.
- Barèmes indépendants SnG et SnG turbo pour chaque nombre de joueurs configuré. Chaque barème comprend les points par kill, l'option « le vainqueur récupère son propre kill » et les points de chaque place (fixes ou multipliés par le nombre de joueurs).
- Cash : saisie manuelle des points par incréments de 0,25, choix 1 cave ou recave (malus de 100 points). Total attendu = 100 × nombre de caves achetées (recaves comprises). En cas d'écart, la feuille peut être validée malgré tout après confirmation (bouton « Valider malgré l'écart »).
- Sauvegarde automatique dans le localStorage et sauvegarde JSON manuelle.
- Vérification avant export et génération d'un CSV par table avec les colonnes `Rank,Name,Points,Hitman`.
- Nom de fichier `YY-MM-DD_JEU_NUM.csv`. En cash, Hitman reste vide.

## Barèmes initiaux
- SnG (5 à 10 joueurs) : 0 pt par kill. À 5-6 joueurs : 1er = 100 × joueurs, 2e = 50 × joueurs. À 7-10 joueurs : 1er = 75 × joueurs, 2e = 45 × joueurs, 3e = 30 × joueurs. Toutes les autres places : 50 pts fixes.
- SnG turbo (5-6 joueurs) : 25 pts par kill, 1er = 50 × joueurs, 2e = 25 × joueurs, autres places 0 pt.
- Le vainqueur récupère son propre kill (option cochée par défaut).
Le bouton « Rétablir le barème par défaut » remet ces valeurs. « Nouvelle soirée » conserve les barèmes.

## Habillage
Charte CPRM : fond noir, vert #0C8E36, rouge #BA010D, titres en Anton et texte en Montserrat (Google Fonts, chargées si Internet est disponible ; sinon une police de remplacement s'affiche). Logo du club dans `img/logo-cprm.png`.
