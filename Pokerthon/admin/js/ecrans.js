/* =====================================================================
   ecrans.js — AFFICHAGE ET CLICS DES 3 ONGLETS DE L'ADMIN
   ---------------------------------------------------------------------
   - PK.rafraichir() redessine l'onglet courant après chaque action
   - Les boutons portent un attribut data-action="..." : un seul
     gestionnaire de clics (en bas du fichier) fait le lien avec les
     fonctions de import.js / calculs.js / publication.js
   - Ouvre et alimente la fenêtre de superposition (640×1080)
   ===================================================================== */

window.PK = window.PK || {};

const esc = PK.esc, nb = PK.nombre;
const CAT_NOMS = { jetons: "Jetons", bonus: "Bonus", malus: "Malus", neutres: "Neutres" };

PK.onglet = "preparation";
try { PK.onglet = localStorage.getItem(PK.CLES.onglet) || "preparation"; } catch (e) { /* rien */ }

/* ---------- Messages en bas d'écran ---------- */
PK.notifier = function (message, erreur, avecAnnuler) {
  const zone = document.getElementById("notifications");
  if (!zone) { console.log(message); return; }
  const div = document.createElement("div");
  div.className = "notif" + (erreur ? " notif-erreur" : "");
  div.innerHTML = "<span>" + esc(message) + "</span>" + (avecAnnuler ? '<button data-action="annuler" class="btn btn-clair btn-petit">Annuler</button>' : "");
  zone.appendChild(div);
  while (zone.children.length > 3) zone.firstElementChild.remove();   // 3 messages maximum
  setTimeout(function () { div.remove(); }, erreur ? 9000 : 5000);
};

/* ---------- Fenêtre modale ---------- */
PK.ouvrirModale = function (html) {
  const d = document.getElementById("modale");
  d.innerHTML = html;
  if (!d.open) d.showModal();
};
PK.fermerModale = function () {
  const d = document.getElementById("modale");
  if (d.open) d.close();
};

/* ---------- Rafraîchissement général ---------- */
PK.rafraichir = function () {
  document.querySelectorAll("[data-onglet]").forEach(function (b) {
    b.classList.toggle("actif", b.getAttribute("data-onglet") === PK.onglet);
  });
  const zone = document.getElementById("contenu");
  const scroll = window.scrollY;
  if (PK.onglet === "matin") zone.innerHTML = PK.vueMatin();
  else if (PK.onglet === "classement") zone.innerHTML = PK.vueClassement();
  else zone.innerHTML = PK.vuePreparation();
  window.scrollTo(0, scroll);
  PK.rafraichirStatutPub();
  PK.envoyerSuperposition();
};

PK.rafraichirStatutPub = function (enCours) {
  const el = document.getElementById("statut-pub");
  if (!el) return;
  const s = PK.statutPub(), r = PK.reglagesPub();
  let couleur = "gris", texte = "Publication en ligne inactive";
  if (enCours === "envoi") { couleur = "orange"; texte = "Publication en cours…"; }
  else if (s.erreur) { couleur = "rouge"; texte = "Échec de publication" + (s.derniere ? " (dernière réussie : " + s.derniere + ")" : ""); }
  else if (s.derniere) { couleur = "vert"; texte = "Publié à " + s.derniere + (r.auto ? " · auto " + PK.config.publicationIntervalleMinutes + " min" : ""); }
  else if (r.auto) { couleur = "orange"; texte = "Publication auto activée, en attente"; }
  el.innerHTML = '<span class="pastille pastille-' + couleur + '"></span>' + esc(texte);
};

/* =====================================================================
   ONGLET 1 : PRÉPARATION
   ===================================================================== */
PK.vuePreparation = function () {
  const e = PK.etat;
  const sansEquipe = PK.joueursSansEquipe();
  const groupes = e.validation.groupes.filter(function (g) { return g.statut !== "fusionne"; });
  const faits = groupes.filter(function (g) { return g.statut !== "attente"; }).length;
  const q = PK.prochaineQuestion();

  /* --- Import --- */
  let h = '<section class="carte carte-import" id="zone-import">' +
    '<div><strong>' + (e.fichierImporte ? esc(e.fichierImporte) + " importé" : "Aucun CSV importé") + '</strong>' +
    '<div class="discret">' + e.joueurs.length + " joueurs · " + PK.equipesActives().length + " équipes en jeu · " + sansEquipe.length + " joueur(s) sans équipe</div></div>" +
    '<label class="btn btn-vert">Importer un CSV<input type="file" accept=".csv,text/csv" data-change="import-csv" hidden></label>' +
    '<span class="discret">ou glissez le fichier ici</span></section>';

  h += '<div class="colonnes">';

  /* --- 1. Validation --- */
  h += '<section class="carte col-validation"><div class="titre-ligne"><h2>1 · Validation des équipes</h2><span class="discret">' + faits + " / " + groupes.length + " traitées</span></div>" +
    '<div class="barre"><div style="width:' + (groupes.length ? Math.round(100 * faits / groupes.length) : 0) + '%"></div></div>';
  if (!q) {
    h += '<p class="ok">' + (groupes.length ? "Toutes les équipes du CSV sont traitées ✓" : "Importez la feuille d'arrivée pour commencer.") + "</p>";
  } else if (q.type === "proches") {
    const liste = function (g) { return g.joueurIds.map(function (id) { return esc(PK.joueur(id).pseudo); }).join(", "); };
    h += '<div class="question"><div class="etiquette">Noms proches : même équipe ?</div>' +
      '<div class="q-ligne"><strong>' + esc(q.ga.noms.join(" / ")) + "</strong><span>" + liste(q.ga) + "</span></div>" +
      '<div class="q-ligne"><strong>' + esc(q.gb.noms.join(" / ")) + "</strong><span>" + liste(q.gb) + "</span></div>" +
      '<div class="boutons"><button class="btn btn-vert" data-action="fusionner" data-id="' + q.item.id + '">Fusionner</button>' +
      '<button class="btn" data-action="ignorer-proches" data-id="' + q.item.id + '">Ignorer (2 équipes différentes)</button></div></div>';
  } else {
    const g = q.item;
    const compte = {};
    g.joueurIds.forEach(function (id) { const n = PK.joueur(id).equipeSaisie; compte[n] = (compte[n] || 0) + 1; });
    const nomPropose = Object.keys(compte).sort(function (a, b) { return compte[b] - compte[a]; })[0];
    h += '<div class="question"><div class="etiquette">' + (g.joueurIds.length > 1 ? "Même équipe ?" : "Équipe d'un seul joueur ?") + "</div>" +
      g.joueurIds.map(function (id) { const j = PK.joueur(id); return '<div class="q-ligne"><strong>' + esc(j.pseudo) + "</strong><span>a saisi « " + esc(j.equipeSaisie) + " »" + (j.ticket ? " · ticket " + esc(j.ticket) : "") + "</span></div>"; }).join("") +
      '<label class="champ">Nom de l\'équipe<input type="text" id="nom-groupe" value="' + esc(nomPropose) + '"></label>' +
      '<div class="boutons"><button class="btn btn-vert" data-action="valider-groupe" data-id="' + g.id + '">Valider</button>' +
      '<button class="btn" data-action="separer-groupe" data-id="' + g.id + '">Séparer (joueurs sans équipe)</button></div></div>';
  }
  h += "</section>";

  /* --- 2. Sans équipe --- */
  const options = PK.etat.equipes.filter(function (x) { return !x.retiree; })
    .sort(function (a, b) { return a.nom.localeCompare(b.nom, "fr"); })
    .map(function (x) { return '<option value="' + x.id + '">' + esc(x.nom) + " (" + PK.joueursDe(x.id).length + ")</option>"; }).join("");
  h += '<section class="carte col-libres"><h2>2 · Joueurs sans équipe (' + sansEquipe.length + ")</h2>" +
    '<p class="discret">Cochez 1 à ' + PK.config.maxJoueursParEquipe + " joueurs pour créer une équipe ou les ajouter à une équipe existante.</p>" +
    '<div class="liste-libres">' + (sansEquipe.length ? sansEquipe.map(function (j) {
      return '<label class="libre"><input type="checkbox" class="sel-libre" value="' + j.id + '">' + esc(j.pseudo) +
        '<span class="discret">' + (j.equipeSaisie ? "« " + esc(j.equipeSaisie) + " »" : "sans équipe") + "</span></label>";
    }).join("") : '<p class="discret">Personne.</p>') + "</div>" +
    '<div class="ligne-form"><input type="text" id="nom-nouvelle" placeholder="Nom de la nouvelle équipe"><button class="btn btn-vert" data-action="creer-equipe">Créer l\'équipe</button></div>' +
    '<div class="ligne-form"><select id="equipe-cible"><option value="">Ajouter à l\'équipe…</option>' + options + '</select><button class="btn" data-action="ajouter-a-equipe">Ajouter</button></div>' +
    '<div class="ligne-form"><input type="text" id="pseudo-nouveau" placeholder="Pseudo d\'un joueur arrivé sur place"><button class="btn" data-action="ajouter-joueur">+ Joueur</button></div>' +
    "</section>";

  /* --- 3. Équipes et présences --- */
  const actives = PK.etat.equipes.filter(function (x) { return !x.retiree; }).sort(function (a, b) { return a.nom.localeCompare(b.nom, "fr", { sensitivity: "base" }); });
  const retirees = PK.etat.equipes.filter(function (x) { return x.retiree; });
  h += '<section class="carte col-equipes"><div class="titre-ligne"><h2>3 · Équipes et pointage des présences (' + PK.equipesActives().length + ")</h2>" +
    '<span class="discret">Décochez les absents · une équipe sans présent n\'est pas exportée · une équipe d\'un joueur ne joue qu\'un tournoi</span></div>' +
    '<div class="table-equipes">' + (actives.length ? actives.map(function (eq) {
      const joueurs = PK.joueursDe(eq.id);
      const presents = joueurs.filter(function (j) { return j.present; }).length;
      let jeu;
      if (presents === 0) jeu = '<span class="badge badge-rouge">aucun présent</span>';
      else if (presents === 1) jeu = '<select data-change="tournoi-solo" data-id="' + eq.id + '">' + PK.TOURNOIS.map(function (t) {
        return '<option value="' + t + '"' + (eq.tournoiSolo === t ? " selected" : "") + ">" + (t === "chaos" ? "Chaos" : "Turbo") + " seulement</option>";
      }).join("") + "</select>";
      else jeu = '<span class="discret">Chaos + Turbo</span>';
      return '<div class="ligne-equipe' + (presents === 0 ? " grise" : "") + '">' +
        '<input class="nom-equipe" type="text" value="' + esc(eq.nom) + '" data-change="renommer" data-id="' + eq.id + '" aria-label="Nom de l\'équipe">' +
        '<div class="joueurs">' + joueurs.map(function (j) {
          return '<span class="puce-joueur' + (j.present ? "" : " absent") + '"><label><input type="checkbox" data-change="presence" data-id="' + j.id + '"' + (j.present ? " checked" : "") + ">" + esc(j.pseudo) + "</label>" +
            '<button class="x" data-action="sortir" data-id="' + j.id + '" aria-label="Retirer ' + esc(j.pseudo) + ' de l\'équipe">✕</button></span>';
        }).join("") + "</div>" +
        '<span class="badge' + (presents === 1 ? " badge-rouge" : "") + '">' + presents + " présent" + (presents > 1 ? "s" : "") + "</span>" +
        "<div>" + jeu + "</div>" +
        '<button class="btn btn-petit" data-action="retirer-equipe" data-id="' + eq.id + '">Retirer</button></div>';
    }).join("") : '<p class="discret">Aucune équipe pour l\'instant.</p>') + "</div>" +
    (retirees.length ? '<details class="retirees"><summary>' + retirees.length + " équipe(s) retirée(s)</summary>" + retirees.map(function (eq) {
      return '<div class="ligne-retiree"><span>' + esc(eq.nom) + '</span><button class="btn btn-petit" data-action="retirer-equipe" data-id="' + eq.id + '">Réintégrer</button></div>';
    }).join("") + "</details>" : "") +
    "</section>";
  h += "</div>";

  /* --- 4. Export --- */
  h += '<section class="carte carte-export"><h2>4 · Export pour Tournament Director</h2><span class="discret">Un CSV par tournoi, un nom d\'équipe par ligne</span>' +
    '<div class="boutons">' + PK.TOURNOIS.map(function (t) {
      return '<button class="btn btn-vert" data-action="export-td" data-t="' + t + '">Exporter ' + (t === "chaos" ? "Chaos" : "Turbo") + ".csv · " + PK.inscrits(t).length + " équipes</button>";
    }).join("") + "</div></section>";
  return h;
};

/* =====================================================================
   ONGLET 2 : MATIN
   ===================================================================== */
PK.vueMatin = function () {
  let h = '<div class="barre-annuler"><button class="btn btn-clair" data-action="annuler">↶ Annuler la dernière action</button>' +
    '<span class="discret">' + (PK.etat.derniereAction ? "Dernière action : " + esc(PK.etat.derniereAction.libelle) + " (" + esc(PK.etat.derniereAction.heure) + ")" : "Aucune action pour l'instant") + "</span></div>";
  h += '<div class="colonnes">';
  PK.TOURNOIS.forEach(function (t) {
    const tr = PK.tournoi(t);
    const eq = PK.equilibrage(tr.restants.length, tr.maxTable);
    h += '<section class="carte col-tournoi"><div class="titre-ligne"><h2>' + esc(tr.nom) + "</h2>" +
      '<div class="compteur"><span class="gros">' + tr.restants.length + '</span><span class="discret"> / ' + tr.inscrits.length + "</span><div class=\"discret\">joueurs restants</div></div></div>" +
      '<div class="ligne-form"><label class="champ-inline">Max par table <input type="number" min="2" max="10" value="' + tr.maxTable + '" data-change="max-table" data-t="' + t + '"></label>' +
      '<span class="equilibrage' + (eq.casser ? " casser" : "") + '">Équilibrage : ' + esc(eq.texte) + "</span></div>";
    if (tr.termine) {
      h += '<div class="vainqueur">🏆 Vainqueur : ' + esc(tr.vainqueur.nom) + " · " + nb(PK.gain(1)) + " jetons</div>";
    } else if (tr.inscrits.length) {
      h += '<p class="discret">Cliquez sur l\'équipe éliminée : sa place est calculée automatiquement.</p><div class="grille-equipes">' +
        tr.restants.map(function (e) { return '<button class="btn-equipe" data-action="eliminer" data-t="' + t + '" data-id="' + e.id + '">' + esc(e.nom) + "</button>"; }).join("") + "</div>";
    } else {
      h += '<p class="discret">Aucune équipe inscrite (onglet Préparation).</p>';
    }
    const elims = tr.elims.slice().reverse();
    if (elims.length) {
      h += '<div class="etiquette">Éliminations</div><div class="liste-elims">' + elims.map(function (x) {
        return '<div class="elim"><span>' + x.place + "e · " + esc(PK.equipe(x.equipeId).nom) + '</span><span class="discret">' + nb(PK.gain(x.place)) + " · " + esc(x.heure) + "</span></div>";
      }).join("") + "</div>";
    }
    h += "</section>";
  });

  /* Enveloppes */
  const res = PK.resumeEnveloppes();
  h += '<section class="carte col-enveloppes"><div class="titre-ligne"><h2>Enveloppes</h2><span class="compteur"><span class="gros">' + res.restantes + '</span><span class="discret"> / ' + res.total + "</span></span></div>" +
    '<p class="discret">Clic = enveloppe ouverte. Pour une enveloppe de jetons, l\'équipe gagnante est demandée.</p>';
  ["jetons", "bonus", "malus", "neutres"].forEach(function (cat) {
    const envs = PK.etat.enveloppes.filter(function (x) { return x.cat === cat; });
    const reste = envs.filter(function (x) { return !x.ouverte; }).length;
    h += '<div class="titre-cat"><span>' + CAT_NOMS[cat] + '</span><span class="discret">' + reste + " / " + envs.length + " restantes</span></div>" +
      '<div class="grille-env">' + envs.map(function (x) {
        const eq = x.equipeId ? PK.equipe(x.equipeId) : null;
        return '<button class="env env-' + cat + (x.ouverte ? " ouverte" : "") + '" data-action="' + (x.ouverte ? "enveloppe-ouverte" : "enveloppe") + '" data-id="' + x.id + '" title="' + esc(x.description) + '">' +
          esc(x.nom) + (x.ouverte && eq ? '<small>→ ' + esc(eq.nom) + "</small>" : "") + "</button>";
      }).join("") + "</div>";
  });
  h += "</section></div>";
  return h;
};

/* =====================================================================
   ONGLET 3 : CLASSEMENT
   ===================================================================== */
PK.texteStatut = function (s) {
  if (s.etat === "non") return '<span class="badge badge-gris">non joué</span>';
  if (s.etat === "enjeu") return '<span class="badge badge-vert">en jeu</span>';
  if (s.etat === "vainqueur") return '<span class="badge badge-or">1er</span>';
  return '<span class="badge">' + s.place + "e</span>";
};

PK.vueClassement = function () {
  const c = PK.calculTout();
  const r = PK.reglagesPub();
  let h = '<div class="colonnes"><section class="carte col-classement"><div class="titre-ligne"><h2>Stacks des équipes pour le Main Event</h2>' +
    '<span class="discret">Réel = ' + nb(PK.config.stackBase) + " + enveloppes + gains acquis + correction · Min = au pire · Max = au mieux</span></div>";
  if (c.top3.length) {
    h += '<div class="top3">' + c.top3.map(function (x, i) {
      return '<div class="top3-item"><span class="rang">' + (i + 1) + "</span><strong>" + esc(x.nom) + "</strong><span>" + nb(x.reel) + (c.fini ? "" : ' <small class="discret">(assuré ' + nb(x.min) + ")</small>") + "</span></div>";
    }).join("") + '</div><p class="discret">Top 3 ' + (c.fini ? "selon le stack réel." : "selon le minimum assuré de chaque équipe, quoi qu'il arrive.") + "</p>";
  }
  h += '<div class="defile"><table class="tableau"><thead><tr><th>Équipe</th><th>Chaos</th><th>Turbo</th><th>Enveloppes</th><th class="num">Réel</th><th class="num">Min</th><th class="num">Max</th><th>Correction</th></tr></thead><tbody>' +
    c.equipes.map(function (x) {
      return "<tr><td><strong>" + esc(x.nom) + '</strong><div class="discret">' + esc(x.pseudos.join(" · ")) + "</div></td>" +
        "<td>" + PK.texteStatut(x.statuts.chaos) + "</td><td>" + PK.texteStatut(x.statuts.turbo) + "</td>" +
        "<td>" + (x.enveloppes ? nb(x.enveloppes) : "—") + "</td>" +
        '<td class="num gros-chiffre">' + nb(x.reel) + "</td>" +
        '<td class="num vert">' + (x.enJeu ? nb(x.min) : "—") + '</td><td class="num discret">' + (x.enJeu ? nb(x.max) : "—") + "</td>" +
        '<td><button class="btn btn-petit" data-action="corriger" data-id="' + x.id + '">Corriger…</button>' +
        (x.correction ? '<div class="discret">' + (x.correction > 0 ? "+" : "") + nb(x.correction) + (x.motif ? " · " + esc(x.motif) : "") + "</div>" : "") + "</td></tr>";
    }).join("") + "</tbody></table></div></section>";

  /* Colonne de droite */
  h += '<aside class="carte col-reglages">' +
    '<h2>Matinée</h2><p class="discret">' + (c.fini ? "Matinée terminée : la page publique affiche les stacks de départ." : "La matinée se termine d'elle-même quand les deux tournois ont un vainqueur.") + "</p>" +
    '<button class="btn" data-action="cloturer">' + (PK.etat.clos ? "Rouvrir la matinée" : "Clôturer la matinée maintenant") + "</button>" +
    '<button class="btn" data-action="export-stacks">Exporter équipes + stacks (CSV)</button>' +
    '<h2>Publication en ligne</h2>' +
    '<label class="case"><input type="checkbox" data-change="pub-auto"' + (r.auto ? " checked" : "") + "> Automatique toutes les " + PK.config.publicationIntervalleMinutes + " min</label>" +
    '<div id="statut-pub-detail" class="discret">' + esc(PK.statutPub().erreur ? "Erreur : " + PK.statutPub().erreur : (PK.statutPub().derniere ? "Dernière publication : " + PK.statutPub().derniere : "Jamais publié")) + "</div>" +
    '<button class="btn btn-vert" data-action="publier">Publier maintenant</button>' +
    '<p class="discret">Page publique : <a href="' + esc(PK.adressePublique()) + '" target="_blank" rel="noopener">' + esc(PK.adressePublique()) + "</a></p>" +
    '<details><summary>Réglages GitHub</summary>' +
    '<label class="champ">Propriétaire<input id="gh-proprietaire" value="' + esc(r.proprietaire) + '"></label>' +
    '<label class="champ">Dépôt<input id="gh-depot" value="' + esc(r.depot) + '"></label>' +
    '<label class="champ">Branche<input id="gh-branche" value="' + esc(r.branche) + '"></label>' +
    '<label class="champ">Chemin de data.json<input id="gh-chemin" value="' + esc(r.chemin) + '"></label>' +
    '<label class="champ">Jeton GitHub<input id="gh-jeton" type="password" placeholder="' + (PK.jeton() ? "•••••••• (enregistré)" : "github_pat_…") + '"></label>' +
    '<button class="btn" data-action="enregistrer-github">Enregistrer les réglages</button></details>' +
    '<h2>Sauvegarde</h2>' +
    '<button class="btn" data-action="exporter-sauvegarde">Exporter la sauvegarde</button>' +
    '<label class="btn">Importer une sauvegarde<input type="file" accept=".json" data-change="import-sauvegarde" hidden></label>' +
    '<details><summary>Zone dangereuse</summary>' +
    '<button class="btn btn-rouge" data-action="reinit-enveloppes">Réinitialiser les enveloppes</button>' +
    '<button class="btn btn-rouge" data-action="reinit-tout">Tout réinitialiser</button></details>' +
    "</aside></div>";
  return h;
};

PK.exporterStacks = function () {
  const c = PK.calculTout();
  const ligne = function (cols) { return cols.map(function (x) { x = String(x); return /[;"]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x; }).join(";"); };
  const lignes = [ligne(["Équipe", "Joueurs", "Stack", "Correction", "Motif"])].concat(c.equipes.map(function (x) {
    return ligne([x.nom, x.pseudos.join(" / "), x.reel, x.correction, x.motif]);
  }));
  PK.telecharger("Pokerthon-stacks-main-event.csv", "﻿" + lignes.join("\r\n") + "\r\n", "text/csv;charset=utf-8");
};

/* =====================================================================
   SUPERPOSITION (fenêtre 640×1080 sur le vidéoprojecteur)
   ===================================================================== */
PK.fenetreSup = null;
PK.ouvrirSuperposition = function () {
  PK.fenetreSup = window.open("superposition.html", "pokerthon_superposition", "width=640,height=1080,menubar=no,toolbar=no,location=no");
  setTimeout(PK.envoyerSuperposition, 600);
};
PK.envoyerSuperposition = function () {
  const d = PK.donneesSuperposition();
  PK.ecrireJSON(PK.CLES.affichage, d);
  if (PK.fenetreSup && !PK.fenetreSup.closed) {
    try { PK.fenetreSup.postMessage({ type: "pokerthon-affichage", donnees: d }, "*"); } catch (e) { /* rien */ }
  }
};
window.addEventListener("message", function (ev) {
  if (ev.data && ev.data.type === "pokerthon-pret") {
    if (ev.source) PK.fenetreSup = ev.source;
    PK.envoyerSuperposition();
  }
});

/* =====================================================================
   CLICS ET SAISIES
   ===================================================================== */
PK.cochesLibres = function () {
  return Array.prototype.map.call(document.querySelectorAll(".sel-libre:checked"), function (x) { return x.value; });
};

PK.modaleEnveloppe = function (envId) {
  const env = PK.etat.enveloppes.find(function (x) { return x.id === envId; });
  const chaos = PK.tournoi("chaos");
  const autres = PK.equipesActives().filter(function (e) { return !chaos.restants.some(function (r) { return r.id === e.id; }); })
    .sort(function (a, b) { return a.nom.localeCompare(b.nom, "fr"); });
  const bouton = function (e) { return '<button class="btn-equipe" data-action="attribuer" data-env="' + env.id + '" data-id="' + e.id + '">' + esc(e.nom) + "</button>"; };
  PK.ouvrirModale('<div class="modale-contenu"><div class="etiquette">Enveloppe ouverte</div><div class="modale-titre">' + esc(env.nom) + " jetons</div>" +
    "<p>À quelle équipe attribuer l'enveloppe ? (équipes encore dans le " + esc(PK.config.tournois.chaos) + ")</p>" +
    '<div class="grille-equipes trois">' + chaos.restants.map(bouton).join("") + "</div>" +
    (autres.length ? '<details><summary>Autres équipes</summary><div class="grille-equipes trois">' + autres.map(bouton).join("") + "</div></details>" : "") +
    '<div class="boutons droite"><button class="btn" data-action="fermer-modale">Annuler</button></div></div>');
};

PK.modaleCorrection = function (equipeId) {
  const e = PK.equipe(equipeId);
  const x = PK.calculEquipe(e);
  PK.ouvrirModale('<div class="modale-contenu"><div class="etiquette">Correction du stack</div><div class="modale-titre">' + esc(e.nom) + "</div>" +
    '<p>Stack réel actuel : <strong>' + nb(x.reel) + "</strong>" + (x.correction ? " (dont correction " + nb(x.correction) + ")" : "") + "</p>" +
    '<label class="champ">Nouveau stack réel<input type="number" id="corr-total" step="1000" value="' + x.reel + '"></label>' +
    '<label class="champ">Motif (visible dans l\'admin uniquement)<input type="text" id="corr-motif" value="' + esc(e.motif || "") + '"></label>' +
    '<div class="boutons droite"><button class="btn" data-action="fermer-modale">Annuler</button>' +
    '<button class="btn" data-action="corriger-zero" data-id="' + e.id + '">Supprimer la correction</button>' +
    '<button class="btn btn-vert" data-action="corriger-ok" data-id="' + e.id + '">Enregistrer</button></div></div>');
};

document.addEventListener("click", function (ev) {
  const el = ev.target.closest("[data-action]");
  if (!el) return;
  const a = el.getAttribute("data-action"), id = el.getAttribute("data-id"), t = el.getAttribute("data-t");
  switch (a) {
    case "onglet":
      PK.onglet = el.getAttribute("data-onglet");
      try { localStorage.setItem(PK.CLES.onglet, PK.onglet); } catch (e) { /* rien */ }
      window.scrollTo(0, 0); PK.rafraichir(); break;
    case "annuler": PK.annuler(); break;
    case "ouvrir-superposition": PK.ouvrirSuperposition(); break;
    case "exporter-sauvegarde": PK.exporterSauvegarde(); break;
    /* Préparation */
    case "fusionner": PK.fusionnerProches(id); break;
    case "ignorer-proches": PK.ignorerProches(id); break;
    case "valider-groupe": PK.validerGroupe(id, document.getElementById("nom-groupe").value); break;
    case "separer-groupe": PK.separerGroupe(id); break;
    case "creer-equipe": {
      const ids = PK.cochesLibres();
      if (!ids.length) { PK.notifier("Cochez au moins un joueur.", true); break; }
      PK.creerEquipeAvec(document.getElementById("nom-nouvelle").value, ids); break;
    }
    case "ajouter-a-equipe": {
      const ids = PK.cochesLibres(), cible = document.getElementById("equipe-cible").value;
      if (!ids.length || !cible) { PK.notifier("Cochez des joueurs et choisissez une équipe.", true); break; }
      PK.ajouterAEquipe(cible, ids); break;
    }
    case "ajouter-joueur": PK.ajouterJoueurSurPlace(document.getElementById("pseudo-nouveau").value, null); break;
    case "sortir": PK.sortirDeLEquipe(id); break;
    case "retirer-equipe": PK.basculerRetrait(id); break;
    case "export-td": PK.exporterTD(t); break;
    /* Matin */
    case "eliminer": PK.eliminer(t, id); break;
    case "enveloppe": {
      const env = PK.etat.enveloppes.find(function (x) { return x.id === id; });
      if (env.cat === "jetons") PK.modaleEnveloppe(id);
      else { PK.ouvrirEnveloppe(id, null); PK.notifier("Enveloppe « " + env.nom + " » ouverte.", false, true); }
      break;
    }
    case "attribuer": PK.fermerModale(); PK.ouvrirEnveloppe(el.getAttribute("data-env"), id); break;
    case "enveloppe-ouverte":
      if (confirm("Remettre cette enveloppe en jeu ?")) PK.remettreEnveloppe(id);
      break;
    case "fermer-modale": PK.fermerModale(); break;
    /* Classement */
    case "corriger": PK.modaleCorrection(id); break;
    case "corriger-ok": {
      const v = parseInt(document.getElementById("corr-total").value, 10);
      if (isNaN(v)) { PK.notifier("Montant invalide.", true); break; }
      PK.fermerModale(); PK.corrigerEquipe(id, v, document.getElementById("corr-motif").value); break;
    }
    case "corriger-zero": {
      const e = PK.equipe(id);
      PK.fermerModale(); PK.action("Correction supprimée : " + e.nom, function () { e.correction = 0; e.motif = ""; }); break;
    }
    case "cloturer": PK.cloturer(); break;
    case "export-stacks": PK.exporterStacks(); break;
    case "publier": PK.publier(true); break;
    case "enregistrer-github": {
      const r = PK.reglagesPub();
      ["proprietaire", "depot", "branche", "chemin"].forEach(function (k) { r[k] = document.getElementById("gh-" + k).value.trim() || r[k]; });
      const j = document.getElementById("gh-jeton").value;
      if (j) PK.enregistrerJeton(j);
      PK.enregistrerReglagesPub(r);
      PK.notifier("Réglages GitHub enregistrés."); break;
    }
    case "reinit-enveloppes": PK.reinitialiserEnveloppes(); break;
    case "reinit-tout": PK.reinitialiserTout(); break;
  }
});

document.addEventListener("change", function (ev) {
  const el = ev.target.closest("[data-change]");
  if (!el) return;
  const c = el.getAttribute("data-change"), id = el.getAttribute("data-id");
  switch (c) {
    case "import-csv": if (el.files[0]) PK.lireFichierCSV(el.files[0]); el.value = ""; break;
    case "import-sauvegarde": if (el.files[0]) PK.importerSauvegarde(el.files[0]); el.value = ""; break;
    case "presence": PK.basculerPresence(id); break;
    case "renommer": PK.renommerEquipe(id, el.value); break;
    case "tournoi-solo": PK.choisirTournoiSolo(id, el.value); break;
    case "max-table": PK.changerMaxTable(el.getAttribute("data-t"), el.value); break;
    case "pub-auto": {
      const r = PK.reglagesPub(); r.auto = el.checked; PK.enregistrerReglagesPub(r);
      if (r.auto) PK.publier(false);
      break;
    }
  }
});

/* Glisser-déposer du CSV n'importe où sur l'onglet Préparation */
document.addEventListener("dragover", function (ev) { ev.preventDefault(); });
document.addEventListener("drop", function (ev) {
  ev.preventDefault();
  const f = ev.dataTransfer && ev.dataTransfer.files[0];
  if (!f) return;
  if (/\.json$/i.test(f.name)) PK.importerSauvegarde(f);
  else PK.lireFichierCSV(f);
});

/* Entrée = valider dans les champs texte principaux */
document.addEventListener("keydown", function (ev) {
  if (ev.key !== "Enter" || !ev.target.id) return;
  const map = { "nom-groupe": "valider-groupe", "nom-nouvelle": "creer-equipe", "pseudo-nouveau": "ajouter-joueur" };
  const action = map[ev.target.id];
  if (action) { const b = document.querySelector('[data-action="' + action + '"]'); if (b) b.click(); }
});

/* ---------- Démarrage ---------- */
document.addEventListener("DOMContentLoaded", function () {
  PK.charger();
  PK.rafraichir();
  PK.demarrerPublicationAuto();
});
