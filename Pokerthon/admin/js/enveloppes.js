/* =====================================================================
   enveloppes.js — LISTE DES ENVELOPPES DU MYSTERY BOUNTY CHAOS
   ---------------------------------------------------------------------
   Le contenu entre les accolades est écrit exactement comme du JSON.
   (Chrome refuse de lire un fichier .json quand la page est ouverte
   en double-clic : c'est pour ça qu'il est rangé dans un fichier .js.)

   4 catégories :
     - "jetons"  : "valeur" = jetons ajoutés à l'équipe pour le Main Event,
                   "quantite" = nombre d'enveloppes identiques
     - "bonus", "malus", "neutres" : "quantite" facultative (1 par défaut)

   ⚠ Modifier cette liste APRÈS le début du tournoi n'a aucun effet sur les
   enveloppes déjà créées : utiliser « Réinitialiser les enveloppes » dans
   l'onglet Classement (uniquement avant le début !).
   ===================================================================== */

window.PK = window.PK || {};

PK.listeEnveloppes = {
  "jetons": [
    { "nom": "500 000", "valeur": 500000, "quantite": 1 },
    { "nom": "200 000", "valeur": 200000, "quantite": 1 },
    { "nom": "100 000", "valeur": 100000, "quantite": 1 },
    { "nom": "25 000",  "valeur": 25000,  "quantite": 8 }
  ],
  "bonus": [
    { "nom": "+10 BB",           "description": "Le joueur reçoit 10 grosses blindes supplémentaires." },
    { "nom": "Extra life",       "description": "Éliminé, il revient avec le stack moyen du tournoi au moment de son élimination." },
    { "nom": "Win the button",   "description": "Jusqu'à la fin du niveau suivant, chaque coup gagné lui donne le bouton." },
    { "nom": "3e carte",         "description": "Jusqu'à la fin du niveau suivant, il joue avec 3 cartes en main." },
    { "nom": "Récompense bonus", "description": "Jusqu'à la fin du niveau suivant, chaque coup gagné avant l'abattage : chaque autre joueur de la table lui donne 1 BB." },
    { "nom": "Nouvelle river",   "description": "Une fois dans le tournoi, il peut demander une nouvelle river, même à l'abattage." }
  ],
  "malus": [
    { "nom": "Double down",           "description": "Son stack est divisé par 2." },
    { "nom": "Limitation de vitesse", "description": "Jusqu'à la fin du niveau suivant, mise et relance minimales uniquement." },
    { "nom": "Double taxe",           "description": "Quand les blindes lui reviennent, il paie le double : SB, BB et ante." },
    { "nom": "Burn cards",            "description": "Jusqu'à la fin du niveau suivant, avant le flop : il donne une carte face cachée et récupère la carte brûlée à l'aveugle." }
  ],
  "neutres": [
    { "nom": "Pas de préflop", "description": "Toute la table, jusqu'à la fin du niveau suivant : chaque coup commence au flop." },
    { "nom": "Show one",       "description": "Toute la table, jusqu'à la fin du niveau suivant : le gagnant montre une carte, sinon 5 BB en ante." },
    { "nom": "Killer",         "description": "Toute la table, jusqu'à la fin du niveau suivant : un tapis payé arrête la main, sans autre carte commune." }
  ]
};
