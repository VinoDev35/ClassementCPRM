# Pokerthon 2026 · Suivi des tournois du matin

Outil de suivi des tournois du matin du tournoi par équipes : import des inscrits, validation des équipes, pointage, éliminations, enveloppes du Mystery Bounty Chaos, stacks des équipes pour le Main Event, affichage sur le vidéoprojecteur et page publique accessible par QR code.

Il n'y a **rien à installer** : tout s'ouvre dans Chrome ou Edge.

```
Pokerthon/
├── admin/                  ← à ouvrir sur le PC (double-clic sur admin.html)
│   ├── admin.html / admin.css
│   ├── superposition.html / superposition.css   (fenêtre 640×1080)
│   ├── js/
│   │   ├── config.js        ← barème, réglages, dépôt GitHub par défaut
│   │   ├── enveloppes.js    ← liste des 24 enveloppes (format JSON)
│   │   ├── donnees.js       ← sauvegarde, annulation
│   │   ├── import.js        ← CSV, regroupement, préparation des équipes
│   │   ├── calculs.js       ← places, réel/min/max, équilibrage
│   │   ├── publication.js   ← envoi de data.json sur GitHub
│   │   ├── ecrans.js        ← affichage des 3 onglets
│   │   └── superposition.js ← fenêtre du vidéoprojecteur
│   └── img/
└── affichage/              ← page publique (GitHub Pages + QR code)
    ├── index.html / style.css / app.js
    ├── data.json            ← écrit automatiquement par l'admin
    └── img/
```

⚠ Les fichiers doivent rester **ensemble**, dans cette arborescence. Copier `admin.html` seul ne fonctionne pas.

---

## 1. Avant le jour J (une seule fois)

### a) Mettre le dossier sur GitHub
1. Copier le dossier `Pokerthon` dans le dossier local de votre dépôt GitHub Pages (dans VS Code).
2. Faire un commit puis un push (« Commit » puis « Sync » dans VS Code).
3. Vérifier que la page s'ouvre : `https://vinodev35.github.io/Pokerthon/affichage/`
   (si votre dépôt ne s'appelle pas `vinodev35.github.io`, l'adresse est `https://vinodev35.github.io/NOM-DU-DEPOT/Pokerthon/affichage/`).
   Elle doit afficher « Les tournois n'ont pas encore commencé ».

### b) Créer le jeton GitHub (autorise l'admin à publier data.json)
1. Sur github.com : photo de profil → **Settings** → **Developer settings** → **Personal access tokens** → **Fine-grained tokens** → **Generate new token**.
2. **Token name** : `Pokerthon`. **Expiration** : 7 jours (ou la date du lendemain de l'événement).
3. **Repository access** : *Only select repositories* → choisir votre dépôt GitHub Pages.
4. **Permissions** → **Repository permissions** → **Contents** : *Read and write*. Ne rien cocher d'autre.
5. **Generate token**, puis copier le jeton (`github_pat_…`). Il ne s'affiche qu'une fois.

### c) Régler l'admin
1. Ouvrir `Pokerthon/admin/admin.html` dans Chrome (double-clic depuis le dossier local du dépôt).
2. Onglet **Classement** → **Réglages GitHub** : vérifier le propriétaire (`vinodev35`), le **dépôt**, la branche (`main` en général) et le chemin (`Pokerthon/affichage/data.json`). Coller le jeton, puis **Enregistrer les réglages**.
3. Cliquer sur **Publier maintenant** : le voyant doit passer au vert. Une à deux minutes plus tard, la page publique affiche « Mis à jour ».
   - Si un message d'erreur apparaît, il indique la cause (jeton refusé, dépôt introuvable…).
4. **Avant l'événement**, tout remettre à zéro : Classement → Zone dangereuse → **Tout réinitialiser** (les réglages GitHub et le jeton sont conservés).

### d) Le QR code
Générer un QR code vers l'adresse de la page publique (elle est affichée dans l'onglet Classement de l'admin).

---

## 2. Le jour J

### À l'accueil : onglet Préparation
1. **Importer le CSV** de la feuille d'arrivée (bouton ou glisser-déposer).
2. **Validation des équipes** : l'outil pose les questions une par une.
   - *Noms proches* (« HO BB » / « OH BB ») : **Fusionner** ou **Ignorer**.
   - *Même équipe ?* : corriger le nom si besoin, puis **Valider**, ou **Séparer** pour remettre les joueurs dans « sans équipe ».
3. **Joueurs sans équipe** : cocher des joueurs puis **Créer l'équipe**, ou **Ajouter** à une équipe existante. Un joueur arrivé sans réservation s'ajoute avec **+ Joueur**.
4. **Pointage** : décocher les absents. Une équipe sans aucun présent n'est pas exportée. **Retirer** une équipe absente (elle peut être réintégrée plus tard).
5. **Équipe d'un seul joueur** : choisir le tournoi qu'elle joue. Elle ne touche rien pour l'autre.
6. **Exporter Chaos.csv et Turbo.csv** pour Tournament Director (un nom d'équipe par ligne).
7. **Exporter la sauvegarde** (en haut à droite).

### Le matin : onglet Matin
1. **Ouvrir l'affichage** : une fenêtre 640×1080 s'ouvre. La faire glisser sur le vidéoprojecteur, par-dessus la clock de Tournament Director.
2. Onglet Classement : cocher **Automatique toutes les 2 min**.
3. **Élimination** : cliquer sur l'équipe éliminée dans le bon tournoi. La place et le gain sont calculés.
4. **Enveloppe** : cliquer dessus. Pour une enveloppe de jetons, choisir l'équipe qui la reçoit.
5. Une erreur ? **Annuler la dernière action** (jusqu'à 50 actions).
6. L'**équilibrage** des tables s'affiche en permanence (en rouge quand une table est à casser). Le nombre max de joueurs par table se règle pour chaque tournoi.

### Fin de matinée : onglet Classement
- La matinée se termine d'elle-même quand les deux tournois ont un vainqueur : la page publique passe en mode « Stacks de départ du Main Event ».
- **Corriger…** permet d'imposer un stack à une équipe (avec un motif, visible uniquement dans l'admin).
- **Exporter équipes + stacks (CSV)** pour préparer le Main Event.
- **Exporter la sauvegarde** une dernière fois.

---

## 3. Les calculs

| | Formule |
|---|---|
| **Réel** | 20 000 + enveloppes de jetons + gains déjà acquis (tournois où l'équipe est éliminée ou vainqueur) + correction |
| **Minimum** | Réel + gain de la dernière place possible dans chaque tournoi encore en jeu |
| **Maximum** | Réel + 500 000 par tournoi encore en jeu + toutes les enveloppes de jetons restantes si l'équipe est encore dans le Mystery Bounty Chaos |

- **Top 3** : trié par minimum assuré. Il apparaît à la première enveloppe de jetons ouverte ou quand un tournoi descend à 8 joueurs. En fin de matinée, il est trié par stack réel.
- Le minimum et le maximum disparaissent pour une équipe éliminée des deux tournois, et pour toutes les équipes en fin de matinée.

---

## 4. Modifier l'outil
- **Barème, stack de base, délai de publication** : `admin/js/config.js`.
- **Enveloppes** : `admin/js/enveloppes.js`. Le contenu est écrit en JSON. Il est rangé dans un `.js` parce que Chrome refuse de lire un `.json` sur une page ouverte en double-clic. Après une modification, faire « Réinitialiser les enveloppes » (Classement → Zone dangereuse), **uniquement avant le début des tournois**.
- **Couleurs** : en tête de chaque fichier CSS.
- Après une modification : enregistrer, puis recharger la page (F5). Les données du tournoi sont conservées.
- Le JavaScript est écrit en scripts classiques (pas de « modules ») : c'est nécessaire pour l'ouverture en double-clic.

## 5. Sécurités
- Les données sont enregistrées **dans le navigateur à chaque clic** : fermer la page ou recharger ne fait rien perdre.
- **Exporter la sauvegarde** régulièrement (à l'accueil, puis à la fin de chaque tournoi). Elle se réimporte par glisser-déposer du fichier `.json` sur l'admin.
- Le jeton GitHub reste dans ce navigateur : il n'est ni dans la sauvegarde ni dans la page publique.
- Sans Internet, l'admin et la superposition continuent de fonctionner. Seule la publication en ligne attend le retour de la connexion.
- La page publique ne contient que les noms d'équipe, les pseudos et les jetons : pas de numéros de ticket, pas d'absents.
