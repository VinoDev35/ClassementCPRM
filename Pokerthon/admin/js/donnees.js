/* =====================================================================
   donnees.js — ÉTAT DU TOURNOI, SAUVEGARDE ET ANNULATION
   ---------------------------------------------------------------------
   Toutes les données du tournoi vivent dans PK.etat.
   Elles sont enregistrées dans le navigateur (localStorage) à CHAQUE
   action : fermer la page ou recharger (F5) ne fait rien perdre.

   Toute modification passe par PK.action("libellé", function () {...}) :
   - mémorise l'état d'avant (pour « Annuler »),
   - applique la modification,
   - enregistre, puis rafraîchit l'écran et la superposition.

   Le jeton GitHub et les réglages de publication sont rangés à part
   (jamais exportés dans la sauvegarde, jamais annulés).
   ===================================================================== */

window.PK = window.PK || {};

PK.CLES = {
  etat: "pokerthon_etat_v1",
  historique: "pokerthon_historique_v1",
  reglages: "pokerthon_reglages_v1",
  jeton: "pokerthon_jeton_v1",
  publication: "pokerthon_publication_v1",
  affichage: "pokerthon_affichage_v1",
  onglet: "pokerthon_onglet_v1"
};

/* ---------- Création des enveloppes à partir de enveloppes.js ---------- */
PK.creerEnveloppes = function () {
  const liste = [];
  let n = 1;
  ["jetons", "bonus", "malus", "neutres"].forEach(function (cat) {
    (PK.listeEnveloppes[cat] || []).forEach(function (modele) {
      const quantite = modele.quantite || 1;
      for (let i = 0; i < quantite; i++) {
        liste.push({
          id: "env" + (n++),
          cat: cat,
          nom: modele.nom,
          valeur: cat === "jetons" ? (modele.valeur || 0) : 0,
          description: modele.description || "",
          ouverte: false,
          equipeId: null,
          heure: null
        });
      }
    });
  });
  return liste;
};

/* ---------- État vide ---------- */
PK.etatInitial = function () {
  return {
    version: 1,
    compteur: 1,                 // pour fabriquer des identifiants uniques
    fichierImporte: null,        // nom du dernier CSV importé
    joueurs: [],                 // {id, ticket, pseudo, equipeSaisie, present, equipeId}
    equipes: [],                 // {id, nom, retiree, tournoiSolo, correction, motif}
    validation: { groupes: [], proches: [] },
    tournois: {
      chaos: { maxTable: PK.config.maxParTableDefaut, elims: [] },  // elims : {equipeId, place, heure}
      turbo: { maxTable: PK.config.maxParTableDefaut, elims: [] }
    },
    enveloppes: PK.creerEnveloppes(),
    clos: false,                 // matinée clôturée à la main
    derniereAction: null
  };
};

PK.nouvelId = function (prefixe) {
  return prefixe + (PK.etat.compteur++);
};

/* ---------- Lecture / écriture dans le navigateur ---------- */
PK.lireJSON = function (cle, defaut) {
  try {
    const brut = localStorage.getItem(cle);
    return brut ? JSON.parse(brut) : defaut;
  } catch (e) {
    console.warn("Lecture impossible :", cle, e);
    return defaut;
  }
};
PK.ecrireJSON = function (cle, valeur) {
  try {
    localStorage.setItem(cle, JSON.stringify(valeur));
  } catch (e) {
    console.error("Enregistrement impossible :", cle, e);
    PK.notifier && PK.notifier("⚠ Enregistrement impossible dans le navigateur. Exportez une sauvegarde !", true);
  }
};

PK.charger = function () {
  PK.etat = PK.lireJSON(PK.CLES.etat, null) || PK.etatInitial();
  PK.historique = PK.lireJSON(PK.CLES.historique, []);
};

PK.sauver = function () {
  PK.ecrireJSON(PK.CLES.etat, PK.etat);
  PK.ecrireJSON(PK.CLES.historique, PK.historique);
};

/* ---------- Toute modification passe par ici ---------- */
PK.action = function (libelle, modification) {
  const avant = JSON.stringify(PK.etat);
  try {
    modification();
  } catch (e) {
    PK.etat = JSON.parse(avant);
    console.error(e);
    PK.notifier && PK.notifier("Erreur : " + e.message, true);
    return;
  }
  PK.historique.push({ libelle: libelle, etat: avant });
  if (PK.historique.length > PK.config.historiqueMax) PK.historique.shift();
  PK.etat.derniereAction = { libelle: libelle, heure: PK.heure() };
  PK.sauver();
  PK.rafraichir && PK.rafraichir();
};

PK.annuler = function () {
  const dernier = PK.historique.pop();
  if (!dernier) {
    PK.notifier && PK.notifier("Rien à annuler.");
    return;
  }
  PK.etat = JSON.parse(dernier.etat);
  PK.sauver();
  PK.rafraichir && PK.rafraichir();
  PK.notifier && PK.notifier("Annulé : " + dernier.libelle);
};

/* ---------- Sauvegarde dans un fichier ---------- */
PK.telecharger = function (nomFichier, contenu, type) {
  const blob = new Blob([contenu], { type: type || "application/octet-stream" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = nomFichier;
  document.body.appendChild(a);
  a.click();
  setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
};

PK.exporterSauvegarde = function () {
  const nom = "pokerthon-sauvegarde-" + PK.horodatage() + ".json";
  PK.telecharger(nom, JSON.stringify(PK.etat, null, 1), "application/json");
  PK.notifier && PK.notifier("Sauvegarde exportée : " + nom);
};

PK.importerSauvegarde = function (fichier) {
  const lecteur = new FileReader();
  lecteur.onload = function () {
    try {
      const donnees = JSON.parse(lecteur.result);
      if (!donnees || !donnees.joueurs || !donnees.tournois) throw new Error("ce fichier n'est pas une sauvegarde Pokerthon");
      PK.action("Import de la sauvegarde " + fichier.name, function () {
        PK.etat = donnees;
      });
      PK.notifier("Sauvegarde importée.");
    } catch (e) {
      PK.notifier("Import impossible : " + e.message, true);
    }
  };
  lecteur.readAsText(fichier, "utf-8");
};

PK.reinitialiserTout = function () {
  if (!confirm("Tout effacer (joueurs, équipes, éliminations, enveloppes) ?\nPensez à exporter une sauvegarde avant.")) return;
  PK.action("Réinitialisation complète", function () {
    PK.etat = PK.etatInitial();
  });
};

/* ---------- Petits utilitaires ---------- */
PK.heure = function () {
  const d = new Date();
  return String(d.getHours()).padStart(2, "0") + "h" + String(d.getMinutes()).padStart(2, "0");
};
PK.horodatage = function () {
  const d = new Date(), p = function (x) { return String(x).padStart(2, "0"); };
  return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + "_" + p(d.getHours()) + "h" + p(d.getMinutes());
};
PK.esc = function (texte) {
  return String(texte == null ? "" : texte)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
};
PK.nombre = function (n) {
  return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ");
};
