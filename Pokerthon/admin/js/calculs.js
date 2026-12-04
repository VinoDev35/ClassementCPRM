/* =====================================================================
   calculs.js — TOUS LES CALCULS (jamais enregistrés, toujours recalculés)
   ---------------------------------------------------------------------
   - Inscrits de chaque tournoi, joueurs restants, places, vainqueur
   - Stack de chaque équipe :
       RÉEL = base + enveloppes jetons + gains déjà acquis + correction
       MIN  = réel + gain de la dernière place possible dans chaque
              tournoi où l'équipe est encore en jeu
       MAX  = réel + 1re place dans chaque tournoi encore en jeu
              + toutes les enveloppes jetons restantes si encore dans le Chaos
   - Équilibrage des tables
   - Données envoyées à la superposition et à la page publique
   ===================================================================== */

window.PK = window.PK || {};

PK.TOURNOIS = ["chaos", "turbo"];

PK.joueursDe = function (equipeId) {
  return PK.etat.joueurs.filter(function (j) { return j.equipeId === equipeId; });
};
PK.presentsDe = function (equipeId) {
  return PK.joueursDe(equipeId).filter(function (j) { return j.present; });
};

/* Équipe en jeu ce matin : non retirée et au moins un joueur présent */
PK.equipesActives = function () {
  return PK.etat.equipes.filter(function (e) { return !e.retiree && PK.presentsDe(e.id).length > 0; });
};

/* Une équipe d'un seul joueur présent ne joue qu'un tournoi */
PK.estSolo = function (e) { return PK.presentsDe(e.id).length === 1; };
PK.joue = function (e, t) { return !PK.estSolo(e) || e.tournoiSolo === t; };

PK.inscrits = function (t) {
  return PK.equipesActives().filter(function (e) { return PK.joue(e, t); })
    .sort(function (a, b) { return a.nom.localeCompare(b.nom, "fr", { sensitivity: "base" }); });
};

PK.gain = function (place) {
  return PK.config.bareme[place] || PK.config.gainParDefaut;
};

/* État complet d'un tournoi */
PK.tournoi = function (t) {
  const inscrits = PK.inscrits(t);
  const ids = {}; inscrits.forEach(function (e) { ids[e.id] = true; });
  const elims = PK.etat.tournois[t].elims.filter(function (x) { return ids[x.equipeId]; });
  const elimIds = {}; elims.forEach(function (x) { elimIds[x.equipeId] = x; });
  const restants = inscrits.filter(function (e) { return !elimIds[e.id]; });
  const termine = inscrits.length >= 2 && restants.length === 1;
  return {
    cle: t,
    nom: PK.config.tournois[t],
    inscrits: inscrits,
    restants: restants,
    elims: elims,
    elimIds: elimIds,
    termine: termine,
    vainqueur: termine ? restants[0] : null,
    maxTable: PK.etat.tournois[t].maxTable
  };
};

/* Élimination : la place = nombre de joueurs restants avant l'élimination */
PK.eliminer = function (t, equipeId) {
  const tr = PK.tournoi(t);
  if (tr.restants.length <= 1) return;
  const e = PK.equipe(equipeId);
  const place = tr.restants.length;
  PK.action(e.nom + " éliminée du " + tr.nom + " (" + place + "e)", function () {
    PK.etat.tournois[t].elims.push({ equipeId: equipeId, place: place, heure: PK.heure() });
  });
  const apres = PK.tournoi(t);
  PK.notifier(e.nom + " : " + place + "e place · " + PK.nombre(PK.gain(place)) + " jetons" +
    (apres.termine ? " — Vainqueur : " + apres.vainqueur.nom + " !" : ""), false, true);
};

PK.changerMaxTable = function (t, valeur) {
  PK.action("Max par table " + PK.config.tournois[t] + " : " + valeur, function () {
    PK.etat.tournois[t].maxTable = Math.max(2, parseInt(valeur, 10) || PK.config.maxParTableDefaut);
  });
};

/* Équilibrage : 14 joueurs en 6 max -> 3 tables 5-5-4 */
PK.equilibrage = function (n, max) {
  if (n <= 0) return { tables: 0, repartition: [], casser: false, texte: "—" };
  const tables = Math.ceil(n / max);
  const base = Math.floor(n / tables), plus = n % tables;
  const rep = [];
  for (let i = 0; i < tables; i++) rep.push(base + (i < plus ? 1 : 0));
  const tablesAvant = Math.ceil((n + 1) / max);
  const casser = tables < tablesAvant;
  return {
    tables: tables,
    repartition: rep,
    casser: casser,
    texte: tables + " table" + (tables > 1 ? "s" : "") + " · " + rep.join("-") + (casser ? " · une table à casser" : "")
  };
};

/* ---------- Enveloppes ---------- */
PK.ouvrirEnveloppe = function (envId, equipeId) {
  const env = PK.etat.enveloppes.find(function (x) { return x.id === envId; });
  const e = equipeId ? PK.equipe(equipeId) : null;
  PK.action("Enveloppe " + env.nom + (e ? " → " + e.nom : " ouverte"), function () {
    env.ouverte = true; env.equipeId = equipeId || null; env.heure = PK.heure();
  });
};
PK.remettreEnveloppe = function (envId) {
  const env = PK.etat.enveloppes.find(function (x) { return x.id === envId; });
  PK.action("Enveloppe " + env.nom + " remise en jeu", function () {
    env.ouverte = false; env.equipeId = null; env.heure = null;
  });
};
PK.reinitialiserEnveloppes = function () {
  if (!confirm("Recréer les 24 enveloppes à partir de enveloppes.js ?\nToutes les enveloppes ouvertes seront remises en jeu.")) return;
  PK.action("Enveloppes réinitialisées", function () { PK.etat.enveloppes = PK.creerEnveloppes(); });
};
PK.jetonsRestants = function () {
  return PK.etat.enveloppes.filter(function (x) { return x.cat === "jetons" && !x.ouverte; })
    .reduce(function (s, x) { return s + x.valeur; }, 0);
};

/* ---------- Stack d'une équipe ---------- */
PK.calculEquipe = function (e, tournoisCalcules) {
  const tc = tournoisCalcules || { chaos: PK.tournoi("chaos"), turbo: PK.tournoi("turbo") };
  const envJetons = PK.etat.enveloppes.filter(function (x) { return x.ouverte && x.equipeId === e.id && x.cat === "jetons"; })
    .reduce(function (s, x) { return s + x.valeur; }, 0);
  let reel = PK.config.stackBase + envJetons + (e.correction || 0);
  let min = 0, max = 0;
  const statuts = {};
  PK.TOURNOIS.forEach(function (t) {
    const tr = tc[t];
    if (!PK.joue(e, t) || !tr.inscrits.some(function (x) { return x.id === e.id; })) { statuts[t] = { etat: "non" }; return; }
    const el = tr.elimIds[e.id];
    if (el) { statuts[t] = { etat: "elimine", place: el.place }; reel += PK.gain(el.place); return; }
    if (tr.termine) { statuts[t] = { etat: "vainqueur", place: 1 }; reel += PK.gain(1); return; }
    statuts[t] = { etat: "enjeu", restants: tr.restants.length };
    min += PK.gain(tr.restants.length);
    max += PK.gain(1);
  });
  if (statuts.chaos.etat === "enjeu") max += PK.jetonsRestants();
  const enJeu = statuts.chaos.etat === "enjeu" || statuts.turbo.etat === "enjeu";
  return {
    id: e.id, nom: e.nom,
    pseudos: PK.presentsDe(e.id).map(function (j) { return j.pseudo; }),
    enveloppes: envJetons, correction: e.correction || 0, motif: e.motif || "",
    reel: reel, min: reel + min, max: reel + max,
    enJeu: enJeu, statuts: statuts
  };
};

PK.calculTout = function () {
  const tc = { chaos: PK.tournoi("chaos"), turbo: PK.tournoi("turbo") };
  const equipes = PK.equipesActives().map(function (e) { return PK.calculEquipe(e, tc); })
    .sort(function (a, b) { return a.nom.localeCompare(b.nom, "fr", { sensitivity: "base" }); });
  const unJetonOuvert = PK.etat.enveloppes.some(function (x) { return x.ouverte && x.cat === "jetons"; });
  const seuil = PK.TOURNOIS.some(function (t) { return tc[t].inscrits.length > 0 && tc[t].restants.length <= PK.config.top3SeuilJoueurs; });
  const fini = PK.etat.clos || (PK.TOURNOIS.every(function (t) { return tc[t].termine || tc[t].inscrits.length === 0; }) && equipes.length > 0 && PK.TOURNOIS.some(function (t) { return tc[t].termine; }));
  const top3 = (unJetonOuvert || seuil || fini) ? equipes.slice().sort(function (a, b) {
    return (fini ? b.reel - a.reel : (b.min - a.min) || (b.reel - a.reel)) || a.nom.localeCompare(b.nom, "fr");
  }).slice(0, 3) : [];
  return { tournois: tc, equipes: equipes, top3: top3, fini: fini };
};

PK.corrigerEquipe = function (equipeId, nouveauTotal, motif) {
  const e = PK.equipe(equipeId);
  const actuel = PK.calculEquipe(e).reel - (e.correction || 0);
  PK.action("Correction du stack de " + e.nom, function () {
    e.correction = Math.round(nouveauTotal - actuel);
    e.motif = motif || "";
  });
};

PK.cloturer = function () {
  PK.action(PK.etat.clos ? "Matinée rouverte" : "Matinée clôturée", function () { PK.etat.clos = !PK.etat.clos; });
};

/* ---------- Données pour les affichages ---------- */
PK.resumeEnveloppes = function () {
  const res = { total: PK.etat.enveloppes.length, restantes: 0, categories: {} };
  ["jetons", "bonus", "malus", "neutres"].forEach(function (c) { res.categories[c] = []; });
  PK.etat.enveloppes.forEach(function (x) {
    if (!x.ouverte) { res.restantes++; res.categories[x.cat].push({ nom: x.nom, valeur: x.valeur }); }
  });
  return res;
};

/* Pour la fenêtre de superposition (locale) */
PK.donneesSuperposition = function () {
  const tc = { chaos: PK.tournoi("chaos"), turbo: PK.tournoi("turbo") };
  return {
    tournois: PK.TOURNOIS.map(function (t) {
      return { nom: tc[t].nom, restants: tc[t].restants.length, inscrits: tc[t].inscrits.length, vainqueur: tc[t].vainqueur ? tc[t].vainqueur.nom : null };
    }),
    enveloppes: PK.resumeEnveloppes()
  };
};

/* Pour la page publique (data.json) : uniquement des informations publiques */
PK.donneesPubliques = function () {
  const c = PK.calculTout();
  const carte = function (x) {
    return {
      nom: x.nom, pseudos: x.pseudos, reel: x.reel, min: x.min, max: x.max, enJeu: x.enJeu,
      chaos: x.statuts.chaos.etat, turbo: x.statuts.turbo.etat
    };
  };
  return {
    version: 1,
    phase: c.fini ? "fin" : (c.equipes.length ? "matin" : "attente"),
    tournois: PK.TOURNOIS.map(function (t) {
      const tr = c.tournois[t];
      return { cle: t, nom: tr.nom, restants: tr.restants.length, inscrits: tr.inscrits.length, vainqueur: tr.vainqueur ? tr.vainqueur.nom : null };
    }),
    enveloppes: { restantes: PK.resumeEnveloppes().restantes, total: PK.etat.enveloppes.length },
    top3: c.top3.map(carte),
    equipes: c.equipes.map(carte)
  };
};
