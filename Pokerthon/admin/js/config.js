/* =====================================================================
   config.js — RÉGLAGES DU POKERTHON
   ---------------------------------------------------------------------
   Tout ce qu'on peut vouloir modifier sans toucher à la logique.
   Après une modification : enregistrer le fichier puis recharger la page
   (F5). Les données du tournoi ne sont pas perdues.
   ===================================================================== */

window.PK = window.PK || {};

PK.config = {
  // Stack de base de chaque équipe pour le Main Event
  stackBase: 20000,

  // Barème des tournois du matin : place -> jetons pour le Main Event
  bareme: {
    1: 500000,
    2: 300000,
    3: 200000,
    4: 150000,
    5: 125000,
    6: 100000,
    7: 75000,
    8: 50000
  },
  // Gain de toutes les places au-delà du barème (9e et suivantes)
  gainParDefaut: 40000,

  // Les deux tournois du matin (clé interne : nom affiché)
  tournois: {
    chaos: "Mystery Bounty Chaos",
    turbo: "Turbo Classique"
  },
  // Tournoi joué par défaut par une équipe d'un seul joueur
  tournoiSoloParDefaut: "chaos",

  // Nombre de joueurs maximum par table proposé par défaut
  maxParTableDefaut: 6,

  // Nombre maximum de joueurs dans une équipe
  maxJoueursParEquipe: 4,

  // Le top 3 s'affiche à la 1re enveloppe de jetons ouverte
  // ou quand un tournoi descend à ce nombre de joueurs restants
  top3SeuilJoueurs: 8,

  // Publication automatique vers GitHub (en minutes)
  publicationIntervalleMinutes: 2,

  // Réglages GitHub proposés par défaut (modifiables dans l'onglet Classement)
  github: {
    proprietaire: "vinodev35",
    depot: "vinodev35.github.io",
    branche: "main",
    chemin: "Pokerthon/affichage/data.json"
  },

  // Nombre d'actions mémorisées pour le bouton « Annuler »
  historiqueMax: 50
};
