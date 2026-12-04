/* =====================================================================
   publication.js — ENVOI DE data.json SUR GITHUB
   ---------------------------------------------------------------------
   Utilise l'API GitHub (comme si on modifiait le fichier sur github.com).
   - Le jeton reste dans CE navigateur (localStorage), jamais dans la
     sauvegarde ni dans la page publique.
   - Publication automatique toutes les N minutes (config.js), uniquement
     si quelque chose a changé depuis la dernière publication.
   - En cas d'échec (Internet coupé…), rien n'est bloqué : on réessaie
     au cycle suivant.
   ===================================================================== */

window.PK = window.PK || {};

PK.pub = {
  enCours: false,
  minuterie: null
};

PK.reglagesPub = function () {
  const def = PK.config.github;
  const r = PK.lireJSON(PK.CLES.reglages, {});
  return {
    proprietaire: r.proprietaire || def.proprietaire,
    depot: r.depot || def.depot,
    branche: r.branche || def.branche,
    chemin: r.chemin || def.chemin,
    auto: r.auto !== undefined ? r.auto : false
  };
};
PK.enregistrerReglagesPub = function (r) {
  PK.ecrireJSON(PK.CLES.reglages, r);
  PK.rafraichir && PK.rafraichir();
};
PK.jeton = function () {
  try { return localStorage.getItem(PK.CLES.jeton) || ""; } catch (e) { return ""; }
};
PK.enregistrerJeton = function (j) {
  try { localStorage.setItem(PK.CLES.jeton, (j || "").trim()); } catch (e) { /* rien */ }
};
PK.statutPub = function () {
  return PK.lireJSON(PK.CLES.publication, { derniere: null, erreur: null, empreinte: null, sha: null });
};
PK.enregistrerStatutPub = function (s) {
  PK.ecrireJSON(PK.CLES.publication, s);
};

PK.adressePublique = function () {
  const r = PK.reglagesPub();
  const dossier = r.chemin.replace(/data\.json$/, "");
  const racine = (r.depot.toLowerCase() === (r.proprietaire + ".github.io").toLowerCase())
    ? "https://" + r.proprietaire + ".github.io/"
    : "https://" + r.proprietaire + ".github.io/" + r.depot + "/";
  return racine + dossier;
};

/* Texte UTF-8 -> base64 (format demandé par GitHub) */
PK.base64 = function (texte) {
  const octets = new TextEncoder().encode(texte);
  let bin = "";
  for (let i = 0; i < octets.length; i += 8192) bin += String.fromCharCode.apply(null, octets.subarray(i, i + 8192));
  return btoa(bin);
};

/* Empreinte simple pour savoir si quelque chose a changé */
PK.empreinte = function (texte) {
  let h = 0;
  for (let i = 0; i < texte.length; i++) { h = ((h << 5) - h + texte.charCodeAt(i)) | 0; }
  return String(h);
};

PK.publier = async function (forcer) {
  if (PK.pub.enCours) return;
  const r = PK.reglagesPub();
  const jeton = PK.jeton();
  const statut = PK.statutPub();
  if (!jeton) {
    if (forcer) PK.notifier("Aucun jeton GitHub : renseignez-le dans l'onglet Classement.", true);
    return;
  }
  const donnees = PK.donneesPubliques();
  const sansDate = JSON.stringify(donnees);
  const emp = PK.empreinte(sansDate);
  if (!forcer && emp === statut.empreinte) return;          // rien de nouveau

  donnees.majLe = new Date().toISOString();
  const contenu = JSON.stringify(donnees, null, 1);
  const url = "https://api.github.com/repos/" + encodeURIComponent(r.proprietaire) + "/" + encodeURIComponent(r.depot) +
    "/contents/" + r.chemin.split("/").map(encodeURIComponent).join("/");
  const entetes = {
    "Authorization": "Bearer " + jeton,
    "Accept": "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28"
  };

  PK.pub.enCours = true;
  PK.rafraichirStatutPub && PK.rafraichirStatutPub("envoi");
  try {
    // 1. Récupérer l'identifiant (sha) de la version actuelle du fichier
    let sha = null;
    const lecture = await fetch(url + "?ref=" + encodeURIComponent(r.branche) + "&t=" + Date.now(), { headers: entetes, cache: "no-store" });
    if (lecture.status === 200) sha = (await lecture.json()).sha;
    else if (lecture.status !== 404) throw new Error(await PK.messageErreurGitHub(lecture));

    // 2. Envoyer la nouvelle version
    const corps = { message: "Pokerthon : mise à jour " + PK.heure(), content: PK.base64(contenu), branch: r.branche };
    if (sha) corps.sha = sha;
    const envoi = await fetch(url, { method: "PUT", headers: entetes, body: JSON.stringify(corps) });
    if (!envoi.ok) throw new Error(await PK.messageErreurGitHub(envoi));

    PK.enregistrerStatutPub({ derniere: PK.heure(), erreur: null, empreinte: emp });
    if (forcer) PK.notifier("Publié en ligne. La page sera à jour d'ici 1 à 2 minutes.");
  } catch (e) {
    const s = PK.statutPub();
    s.erreur = (e && e.message) ? e.message : String(e);
    PK.enregistrerStatutPub(s);
    if (forcer) PK.notifier("Publication impossible : " + s.erreur, true);
  } finally {
    PK.pub.enCours = false;
    PK.rafraichirStatutPub && PK.rafraichirStatutPub();
  }
};

PK.messageErreurGitHub = async function (reponse) {
  let detail = "";
  try { detail = (await reponse.json()).message || ""; } catch (e) { /* rien */ }
  const textes = {
    401: "jeton refusé (invalide ou expiré)",
    403: "accès refusé : le jeton n'a pas le droit d'écrire dans ce dépôt",
    404: "dépôt ou branche introuvable (vérifiez les réglages)",
    409: "conflit de version, nouvel essai au prochain cycle",
    422: "requête refusée par GitHub"
  };
  return (textes[reponse.status] || "erreur " + reponse.status) + (detail ? " (" + detail + ")" : "");
};

PK.demarrerPublicationAuto = function () {
  if (PK.pub.minuterie) clearInterval(PK.pub.minuterie);
  PK.pub.minuterie = setInterval(function () {
    if (PK.reglagesPub().auto && navigator.onLine !== false) PK.publier(false);
  }, PK.config.publicationIntervalleMinutes * 60 * 1000);
};
