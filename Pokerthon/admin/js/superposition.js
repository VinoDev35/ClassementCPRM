/* =====================================================================
   superposition.js — MISE À JOUR DE LA FENÊTRE 640×1080
   ---------------------------------------------------------------------
   Cette fenêtre ne calcule rien : elle reçoit les données de l'admin
   (même PC, sans Internet) de deux façons :
     1. message direct de l'admin à chaque action (instantané)
     2. lecture du navigateur (localStorage) si la fenêtre est rechargée
   Les « grosses » enveloppes (≥ 100 000) sont mises en avant.
   ===================================================================== */

(function () {
  var CLE = "pokerthon_affichage_v1";
  var SEUIL_GROSSE = 100000;

  function esc(t) {
    return String(t == null ? "" : t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function afficher(d) {
    if (!d) return;
    document.body.classList.remove("sans-donnees");

    document.getElementById("compteurs").innerHTML = d.tournois.map(function (t) {
      return '<div class="compteur"><div class="nom">' + esc(t.nom) + "</div>" +
        (t.vainqueur
          ? '<div class="vainqueur">🏆 ' + esc(t.vainqueur) + '</div><div class="legende">vainqueur</div>'
          : '<div class="valeur">' + t.restants + '</div><div class="legende">joueur' + (t.restants > 1 ? "s" : "") + " restant" + (t.restants > 1 ? "s" : "") + "</div>") +
        "</div>";
    }).join("");

    var e = d.enveloppes;
    document.getElementById("env-total").textContent = e.restantes + " / " + e.total;
    var noms = { jetons: "Jetons", bonus: "Bonus", malus: "Malus", neutres: "Neutres" };
    var h = "";
    ["jetons", "bonus", "malus", "neutres"].forEach(function (cat) {
      var liste = e.categories[cat] || [];
      h += '<div class="cat">' + noms[cat] + " · " + liste.length + "</div>";
      if (!liste.length) { h += '<div class="vide">Toutes ouvertes</div>'; return; }
      if (cat === "jetons") {
        liste = liste.slice().sort(function (a, b) { return b.valeur - a.valeur; });
        h += '<div class="grille grille-jetons">' + liste.map(function (x) {
          return '<div class="jeton' + (x.valeur >= SEUIL_GROSSE ? " gros" : "") + '">' + esc(x.nom) + "</div>";
        }).join("") + "</div>";
      } else {
        h += '<div class="grille grille-effets">' + liste.map(function (x) {
          return '<div class="effet effet-' + cat + '">' + esc(x.nom) + "</div>";
        }).join("") + "</div>";
      }
    });
    document.getElementById("enveloppes").innerHTML = h;
  }

  function lireStockage() {
    try { var b = localStorage.getItem(CLE); return b ? JSON.parse(b) : null; } catch (e) { return null; }
  }

  document.body.classList.add("sans-donnees");
  afficher(lireStockage());

  // 1. Messages directs de l'admin
  window.addEventListener("message", function (ev) {
    if (ev.data && ev.data.type === "pokerthon-affichage") afficher(ev.data.donnees);
  });
  // 2. Changements enregistrés par l'admin dans le navigateur
  window.addEventListener("storage", function (ev) {
    if (ev.key === CLE) afficher(lireStockage());
  });
  // On signale à l'admin qu'on est prêt
  if (window.opener) {
    try { window.opener.postMessage({ type: "pokerthon-pret" }, "*"); } catch (e) { /* rien */ }
  }
})();
