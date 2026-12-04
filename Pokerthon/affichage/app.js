/* =====================================================================
   app.js — PAGE PUBLIQUE
   ---------------------------------------------------------------------
   Lit data.json (publié par l'admin) et l'affiche.
   - Actualisation automatique toutes les 2 minutes, uniquement quand
     la page est à l'écran (économie de batterie), + bouton « Actualiser »
   - Phase « matin » : réel en gros, minimum / maximum en petit pour
     les équipes encore en jeu, top 3 selon le minimum assuré
   - Phase « fin » : nom, pseudos et stack de départ uniquement
   ===================================================================== */

(function () {
  var INTERVALLE = 2 * 60 * 1000;   // actualisation automatique (ms)
  var derniereLecture = 0, donnees = null;

  function $(id) { return document.getElementById(id); }
  function esc(t) {
    return String(t == null ? "" : t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function nb(n) { return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, " "); }
  function sansAccents(t) { return String(t).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, ""); }

  function texteMaj() {
    if (!donnees || !donnees.majLe) return "Pas encore de données";
    var min = Math.floor((Date.now() - new Date(donnees.majLe).getTime()) / 60000);
    if (min < 1) return "Mis à jour à l'instant";
    if (min < 60) return "Mis à jour il y a " + min + " min";
    var d = new Date(donnees.majLe);
    return "Mis à jour à " + d.getHours() + "h" + String(d.getMinutes()).padStart(2, "0");
  }

  function pastille(etat, nom) {
    var t = { enjeu: "en jeu", elimine: "éliminé", non: "non joué", vainqueur: "vainqueur" }[etat] || etat;
    return '<span class="pastille ' + esc(etat) + '">' + esc(nom) + " : " + t + "</span>";
  }

  function carte(e, fin) {
    var detail = !fin && e.enJeu;
    return '<article class="carte" data-recherche="' + esc(sansAccents(e.nom + " " + e.pseudos.join(" "))) + '">' +
      '<div class="nom">' + esc(e.nom) + "</div>" +
      '<div class="pseudos">' + esc(e.pseudos.join(" · ")) + "</div>" +
      '<div class="ligne"><div class="reel">' + nb(e.reel) + "</div>" +
      (detail ? '<div class="minmax">min <b>' + nb(e.min) + "</b><br>max " + nb(e.max) + "</div>" : "") + "</div>" +
      (detail ? '<div class="pastilles">' + pastille(e.chaos, "Chaos") + pastille(e.turbo, "Turbo") + "</div>" : "") +
      "</article>";
  }

  function afficher() {
    var d = donnees;
    $("maj").textContent = texteMaj();
    if (!d) return;
    var fin = d.phase === "fin";
    document.body.classList.toggle("fin", fin);
    $("titre").textContent = fin ? "STACKS DE DÉPART DU MAIN EVENT" : "POKERTHON 2026 · TOURNOIS DU MATIN";

    // Compteurs (matin uniquement)
    var comp = $("compteurs");
    if (!fin && d.phase === "matin") {
      comp.hidden = false;
      comp.innerHTML = d.tournois.map(function (t) {
        return '<div class="compteur"><div class="valeur">' + (t.vainqueur ? "🏆" : t.restants) + '</div><div class="legende">' +
          esc(t.vainqueur ? t.nom + " : " + t.vainqueur : t.nom) + "</div></div>";
      }).join("") + '<div class="compteur"><div class="valeur">' + d.enveloppes.restantes + '</div><div class="legende">Enveloppes</div></div>';
    } else comp.hidden = true;

    // Top 3
    var bloc = $("bloc-top3");
    if (d.top3 && d.top3.length) {
      bloc.hidden = false;
      $("top3").innerHTML = d.top3.map(function (e, i) {
        return '<div class="podium"><div class="rang">' + (i + 1) + '</div><div class="infos"><div class="nom">' + esc(e.nom) + "</div>" +
          '<div class="sous">' + (fin ? esc(e.pseudos.join(" · ")) : "assuré : " + nb(e.min)) + "</div></div>" +
          '<div class="reel">' + nb(e.reel) + "<small>JETONS" + (fin ? "" : " RÉELS") + "</small></div></div>";
      }).join("");
      $("mention").textContent = fin ? "" : "Top 3 établi selon le minimum de jetons que chaque équipe est sûre d'avoir, quoi qu'il arrive.";
      $("mention").hidden = fin;
    } else bloc.hidden = true;

    // Équipes (ordre alphabétique)
    var n = d.equipes.length;
    $("equipes").style.setProperty("--colonnes", n <= 24 ? 6 : n <= 35 ? 7 : 8);
    $("equipes").innerHTML = d.equipes.map(function (e) { return carte(e, fin); }).join("");
    $("bloc-recherche").hidden = n < 6;
    $("vide").hidden = n > 0;
    $("vide").textContent = "Les tournois n'ont pas encore commencé. Revenez à 10h !";
    filtrer();
  }

  function filtrer() {
    var q = sansAccents($("recherche").value.trim());
    Array.prototype.forEach.call(document.querySelectorAll(".carte"), function (c) {
      c.hidden = q && c.getAttribute("data-recherche").indexOf(q) === -1;
    });
  }

  function charger() {
    derniereLecture = Date.now();
    return fetch("data.json?t=" + Date.now(), { cache: "no-store" })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (d) { donnees = d; afficher(); })
      .catch(function () { $("maj").textContent = "Connexion impossible, nouvel essai bientôt"; });
  }

  $("actualiser").addEventListener("click", charger);
  $("recherche").addEventListener("input", filtrer);
  setInterval(function () { if (document.visibilityState === "visible") charger(); }, INTERVALLE);
  setInterval(function () { $("maj").textContent = texteMaj(); }, 30000);
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible" && Date.now() - derniereLecture > 60000) charger();
  });
  charger();
})();
