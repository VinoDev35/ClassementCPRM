/* =====================================================================
   import.js — IMPORT DU CSV ET PRÉPARATION DES ÉQUIPES
   ---------------------------------------------------------------------
   1. Lecture du CSV de la feuille d'arrivée (séparateur ; ou ,
      guillemets, accents, fichiers Excel en Windows-1252 ou UTF-8).
   2. Regroupement des joueurs par nom d'équipe « simplifié »
      (majuscules, accents, apostrophes et ponctuation ignorés).
   3. File de validation manuelle :
        - « Noms proches » (1-2 lettres d'écart ou mêmes lettres) : Fusionner / Ignorer
        - « Même équipe ? » : Valider / Séparer
   4. Actions de préparation : présence, création d'équipe, renommage,
      retrait / réintégration, joueur ajouté sur place, export pour
      Tournament Director.
   ===================================================================== */

window.PK = window.PK || {};

/* ---------- 1. Lecture du fichier ---------- */
PK.lireFichierCSV = function (fichier) {
  const lecteur = new FileReader();
  lecteur.onload = function () {
    let texte = lecteur.result;
    // Caractère « � » = le fichier n'était pas en UTF-8 : on relit en Windows-1252 (Excel)
    if (texte.indexOf("�") !== -1) {
      const l2 = new FileReader();
      l2.onload = function () { PK.importerTexteCSV(l2.result, fichier.name); };
      l2.readAsText(fichier, "windows-1252");
    } else {
      PK.importerTexteCSV(texte, fichier.name);
    }
  };
  lecteur.readAsText(fichier, "utf-8");
};

PK.decouperCSV = function (texte) {
  texte = texte.replace(/^﻿/, "");
  const premiere = texte.split(/\r?\n/)[0] || "";
  const sep = (premiere.split(";").length >= premiere.split(",").length) ? ";" : ",";
  const lignes = [];
  let ligne = [], champ = "", guillemets = false;
  for (let i = 0; i < texte.length; i++) {
    const c = texte[i];
    if (guillemets) {
      if (c === '"') {
        if (texte[i + 1] === '"') { champ += '"'; i++; } else guillemets = false;
      } else champ += c;
    } else if (c === '"') guillemets = true;
    else if (c === sep) { ligne.push(champ); champ = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && texte[i + 1] === "\n") i++;
      ligne.push(champ); champ = "";
      if (ligne.some(function (x) { return x.trim() !== ""; })) lignes.push(ligne);
      ligne = [];
    } else champ += c;
  }
  ligne.push(champ);
  if (ligne.some(function (x) { return x.trim() !== ""; })) lignes.push(ligne);
  return lignes;
};

PK.nettoyerNom = function (nom) {
  return String(nom || "")
    .replace(/''/g, "'")                // double apostrophe saisie par erreur
    .replace(/[‘’`´]/g, "'")
    .replace(/\s+/g, " ")
    .trim();
};

/* Clé simplifiée : « Sexion d’assaut » et « sexion d'assaut » donnent la même clé */
PK.cleNom = function (nom) {
  return PK.nettoyerNom(nom).toLowerCase()
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9 ]/g, "")
    .replace(/\s+/g, " ").trim();
};

PK.importerTexteCSV = function (texte, nomFichier) {
  const lignes = PK.decouperCSV(texte);
  if (lignes.length < 2) { PK.notifier("Le fichier semble vide.", true); return; }
  const entete = lignes[0].map(function (x) { return PK.cleNom(x); });
  let iTicket = entete.findIndex(function (x) { return x.indexOf("ticket") !== -1; });
  let iPseudo = entete.findIndex(function (x) { return x.indexOf("pseudo") !== -1 || x === "nom" || x.indexOf("joueur") !== -1; });
  let iEquipe = entete.findIndex(function (x) { return x.indexOf("equipe") !== -1 || x.indexOf("team") !== -1; });
  if (iPseudo === -1) iPseudo = 1;
  if (iEquipe === -1) iEquipe = 2;

  const dejaLa = {};
  PK.etat.joueurs.forEach(function (j) { dejaLa[PK.cleNom(j.pseudo)] = true; });

  let ajoutes = 0, ignores = 0;
  PK.action("Import de " + nomFichier, function () {
    PK.etat.fichierImporte = nomFichier;
    lignes.slice(1).forEach(function (cols) {
      const pseudo = PK.nettoyerNom(cols[iPseudo]);
      if (!pseudo) return;
      if (dejaLa[PK.cleNom(pseudo)]) { ignores++; return; }
      dejaLa[PK.cleNom(pseudo)] = true;
      PK.etat.joueurs.push({
        id: PK.nouvelId("j"),
        ticket: iTicket >= 0 ? PK.nettoyerNom(cols[iTicket]) : "",
        pseudo: pseudo,
        equipeSaisie: PK.nettoyerNom(cols[iEquipe]),
        present: true,
        equipeId: null
      });
      ajoutes++;
    });
    PK.construireFileValidation();
  });
  PK.notifier(ajoutes + " joueur(s) importé(s)" + (ignores ? " · " + ignores + " déjà présent(s), ignoré(s)" : "") + ".");
};

/* ---------- 2. File de validation ---------- */
PK.distance = function (a, b) {          // distance de Levenshtein
  const m = a.length, n = b.length;
  if (Math.abs(m - n) > 2) return 99;
  let prec = []; for (let j = 0; j <= n; j++) prec[j] = j;
  for (let i = 1; i <= m; i++) {
    const cour = [i];
    for (let j = 1; j <= n; j++) {
      cour[j] = Math.min(prec[j] + 1, cour[j - 1] + 1, prec[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prec = cour;
  }
  return prec[n];
};
PK.memesLettres = function (a, b) {
  const tri = function (s) { return s.replace(/ /g, "").split("").sort().join(""); };
  return a !== b && tri(a) === tri(b);
};

/* Regroupe les joueurs pas encore traités et prépare les questions */
PK.construireFileValidation = function () {
  const v = PK.etat.validation;
  const parCle = {};
  v.groupes.forEach(function (g) { if (g.statut === "attente") parCle[g.cle] = g; });
  const enAttente = {};
  v.groupes.forEach(function (g) { if (g.statut === "attente") g.joueurIds.forEach(function (id) { enAttente[id] = true; }); });

  PK.etat.joueurs.forEach(function (j) {
    if (j.equipeId || enAttente[j.id] || !j.equipeSaisie || j.libre) return;
    const cle = PK.cleNom(j.equipeSaisie);
    if (!cle) return;
    let g = parCle[cle];
    if (!g) {
      g = { id: PK.nouvelId("g"), cle: cle, noms: [], joueurIds: [], statut: "attente" };
      parCle[cle] = g;
      v.groupes.push(g);
    }
    g.joueurIds.push(j.id);
    if (g.noms.indexOf(j.equipeSaisie) === -1) g.noms.push(j.equipeSaisie);
  });

  // Paires de noms proches (pas encore traitées)
  const cles = Object.keys(parCle);
  const dejaVues = {};
  v.proches.forEach(function (p) { dejaVues[p.a + "|" + p.b] = true; dejaVues[p.b + "|" + p.a] = true; });
  for (let i = 0; i < cles.length; i++) {
    for (let k = i + 1; k < cles.length; k++) {
      const a = cles[i], b = cles[k];
      if (dejaVues[a + "|" + b]) continue;
      const court = Math.min(a.length, b.length);
      const proche = (court >= 4 && PK.distance(a, b) <= 2) || PK.memesLettres(a, b);
      if (proche) v.proches.push({ id: PK.nouvelId("p"), a: a, b: b, statut: "attente" });
    }
  }
};

PK.groupeParCle = function (cle) {
  return PK.etat.validation.groupes.find(function (g) { return g.cle === cle && g.statut === "attente"; });
};

/* Prochaine question à poser (les noms proches d'abord) */
PK.prochaineQuestion = function () {
  const v = PK.etat.validation;
  const p = v.proches.find(function (x) {
    return x.statut === "attente" && PK.groupeParCle(x.a) && PK.groupeParCle(x.b);
  });
  if (p) return { type: "proches", item: p, ga: PK.groupeParCle(p.a), gb: PK.groupeParCle(p.b) };
  const g = v.groupes.find(function (x) { return x.statut === "attente"; });
  if (g) return { type: "groupe", item: g };
  return null;
};

PK.fusionnerProches = function (idPaire) {
  PK.action("Fusion de noms proches", function () {
    const p = PK.etat.validation.proches.find(function (x) { return x.id === idPaire; });
    const ga = PK.groupeParCle(p.a), gb = PK.groupeParCle(p.b);
    p.statut = "fusionnee";
    gb.joueurIds.forEach(function (id) { ga.joueurIds.push(id); });
    gb.noms.forEach(function (n) { if (ga.noms.indexOf(n) === -1) ga.noms.push(n); });
    gb.statut = "fusionne";
  });
};

PK.ignorerProches = function (idPaire) {
  PK.action("Noms proches ignorés", function () {
    PK.etat.validation.proches.find(function (x) { return x.id === idPaire; }).statut = "ignoree";
  });
};

PK.validerGroupe = function (idGroupe, nomChoisi) {
  PK.action("Équipe validée : " + nomChoisi, function () {
    const g = PK.etat.validation.groupes.find(function (x) { return x.id === idGroupe; });
    const nom = PK.nettoyerNom(nomChoisi) || g.noms[0];
    const existante = PK.etat.equipes.find(function (e) { return PK.cleNom(e.nom) === PK.cleNom(nom); });
    const equipe = existante || PK.creerEquipeBrute(nom);
    g.joueurIds.forEach(function (id) { PK.joueur(id).equipeId = equipe.id; });
    g.statut = "validee";
  });
};

PK.separerGroupe = function (idGroupe) {
  PK.action("Groupe séparé (joueurs sans équipe)", function () {
    const g = PK.etat.validation.groupes.find(function (x) { return x.id === idGroupe; });
    g.joueurIds.forEach(function (id) { PK.joueur(id).libre = true; });
    g.statut = "separe";
  });
};

/* ---------- 3. Actions de préparation ---------- */
PK.joueur = function (id) { return PK.etat.joueurs.find(function (j) { return j.id === id; }); };
PK.equipe = function (id) { return PK.etat.equipes.find(function (e) { return e.id === id; }); };

PK.creerEquipeBrute = function (nom) {
  const e = { id: PK.nouvelId("e"), nom: PK.nettoyerNom(nom), retiree: false, tournoiSolo: PK.config.tournoiSoloParDefaut, correction: 0, motif: "" };
  PK.etat.equipes.push(e);
  return e;
};

PK.joueursSansEquipe = function () {
  const enAttente = {};
  PK.etat.validation.groupes.forEach(function (g) { if (g.statut === "attente") g.joueurIds.forEach(function (id) { enAttente[id] = true; }); });
  return PK.etat.joueurs.filter(function (j) { return !j.equipeId && !enAttente[j.id]; });
};

PK.creerEquipeAvec = function (nom, joueurIds) {
  nom = PK.nettoyerNom(nom);
  if (!nom) return;
  if (PK.etat.equipes.some(function (e) { return PK.cleNom(e.nom) === PK.cleNom(nom); })) {
    PK.notifier("Une équipe porte déjà ce nom.", true); return;
  }
  if (joueurIds.length > PK.config.maxJoueursParEquipe) {
    PK.notifier("Maximum " + PK.config.maxJoueursParEquipe + " joueurs par équipe.", true); return;
  }
  PK.action("Équipe créée : " + nom, function () {
    const e = PK.creerEquipeBrute(nom);
    joueurIds.forEach(function (id) { PK.joueur(id).equipeId = e.id; });
  });
};

PK.ajouterAEquipe = function (equipeId, joueurIds) {
  const e = PK.equipe(equipeId);
  if (PK.joueursDe(equipeId).length + joueurIds.length > PK.config.maxJoueursParEquipe) {
    PK.notifier("Maximum " + PK.config.maxJoueursParEquipe + " joueurs par équipe.", true); return;
  }
  PK.action("Joueur(s) ajouté(s) à " + e.nom, function () {
    joueurIds.forEach(function (id) { PK.joueur(id).equipeId = equipeId; });
  });
};

PK.sortirDeLEquipe = function (joueurId) {
  const j = PK.joueur(joueurId);
  PK.action(j.pseudo + " retiré de son équipe", function () { j.equipeId = null; j.libre = true; });
};

PK.basculerPresence = function (joueurId) {
  const j = PK.joueur(joueurId);
  PK.action(j.pseudo + (j.present ? " absent" : " présent"), function () { j.present = !j.present; });
};

PK.renommerEquipe = function (equipeId, nom) {
  nom = PK.nettoyerNom(nom);
  const e = PK.equipe(equipeId);
  if (!nom || nom === e.nom) return;
  PK.action("Équipe renommée : " + nom, function () { e.nom = nom; });
};

PK.basculerRetrait = function (equipeId) {
  const e = PK.equipe(equipeId);
  PK.action(e.nom + (e.retiree ? " réintégrée" : " retirée"), function () { e.retiree = !e.retiree; });
};

PK.choisirTournoiSolo = function (equipeId, t) {
  const e = PK.equipe(equipeId);
  PK.action(e.nom + " joue le " + PK.config.tournois[t], function () { e.tournoiSolo = t; });
};

PK.ajouterJoueurSurPlace = function (pseudo, equipeId) {
  pseudo = PK.nettoyerNom(pseudo);
  if (!pseudo) return;
  PK.action("Joueur ajouté : " + pseudo, function () {
    PK.etat.joueurs.push({ id: PK.nouvelId("j"), ticket: "", pseudo: pseudo, equipeSaisie: "", present: true, equipeId: equipeId || null, libre: !equipeId });
  });
};

/* ---------- 4. Export pour Tournament Director ---------- */
PK.exporterTD = function (t) {
  const noms = PK.inscrits(t).map(function (e) { return e.nom; });
  if (!noms.length) { PK.notifier("Aucune équipe inscrite dans ce tournoi.", true); return; }
  const contenu = "﻿" + noms.map(function (n) { return /[;",]/.test(n) ? '"' + n.replace(/"/g, '""') + '"' : n; }).join("\r\n") + "\r\n";
  const nom = (t === "chaos" ? "Chaos" : "Turbo") + ".csv";
  PK.telecharger(nom, contenu, "text/csv;charset=utf-8");
  PK.notifier(nom + " exporté : " + noms.length + " équipes.");
};
