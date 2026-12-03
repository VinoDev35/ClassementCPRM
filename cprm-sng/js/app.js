import { CATEGORIES, SCORING_VERSION, defaultScoring, defaultScoringFor } from "./baremes.js";
import { downloadTableCSV, calculatePoints, cashExpectedTotal, cashEnteredTotal } from "./export.js";

const STORAGE_KEY = "cprm-sng-session-v2";
const $ = selector => document.querySelector(selector);
let adherents = [];
const today = () => new Date().toISOString().slice(0, 10);
function uid() { return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`; }
function emptyPlayer() { return { id: uid(), name: "", rank: "", hitman: "", caves: 1, cashPoints: "" }; }
function zeroRankRules() { return Array.from({ length: 10 }, () => ({ type: "fixed", value: 0 })); }
function newPlayerCountScoring(category, count) { return defaultScoringFor(category, count) || { killPoints: 0, winnerSelfKill: true, ranks: zeroRankRules() }; }
function freshState() {
  return { exportDate: today(), formats: [{ id: uid(), name: "SnG 1", category: "sng", playerCount: 6, tableCount: 1, selected: [] }], tables: [], guests: [], scoring: defaultScoring(), scoringVersion: SCORING_VERSION, scoringEditorCount: { sng: "6", sngTurbo: "6" } };
}

/* ---------- Normalisation / migration des données sauvegardées ---------- */
function normalizeRule(rule) { return rule ? { type: rule.type === "perPlayer" ? "perPlayer" : "fixed", value: Number(rule.value) || 0 } : { type: "fixed", value: 0 }; }
function normalizeConfig(config) {
  return { killPoints: Number(config?.killPoints) || 0, winnerSelfKill: config?.winnerSelfKill !== false, ranks: Array.from({ length: 10 }, (_, i) => normalizeRule(config?.ranks?.[i])) };
}
// Barèmes par défaut des versions précédentes : remplacés automatiquement par les barèmes actuels.
// V1 : exemple 1000/700/500/300/200/100. V2 : turbo 100 × / 50 × joueurs (erreur corrigée en 50 × / 25 ×).
function isObsoleteDefault(config, category) {
  const sample = [1000, 700, 500, 300, 200, 100, 0, 0, 0, 0];
  if (!Number(config.killPoints) && config.ranks.every((r, i) => r.type === "fixed" && Number(r.value) === sample[i])) return true;
  return category === "sngTurbo" && Number(config.killPoints) === 25
    && config.ranks[0].type === "perPlayer" && config.ranks[0].value === 100
    && config.ranks[1].type === "perPlayer" && config.ranks[1].value === 50
    && config.ranks.slice(2).every(r => r.type === "fixed" && !r.value);
}
function normalizeScoring(incoming, category, migrate) {
  if (category === "cash") return { ...(incoming || {}) };
  const byPlayerCount = {};
  if (incoming?.byPlayerCount) {
    for (const [count, config] of Object.entries(incoming.byPlayerCount)) byPlayerCount[count] = normalizeConfig(config);
  } else if (Array.isArray(incoming?.ranks)) {
    byPlayerCount["6"] = normalizeConfig(incoming);
  }
  if (migrate) {
    for (const [count, config] of Object.entries(byPlayerCount)) if (isObsoleteDefault(config, category)) delete byPlayerCount[count];
    const defaults = defaultScoring()[category].byPlayerCount;
    for (const [count, config] of Object.entries(defaults)) if (!byPlayerCount[count]) byPlayerCount[count] = config;
  }
  return { byPlayerCount };
}
function normalizeState(value) {
  const base = freshState();
  const migrate = (Number(value.scoringVersion) || 1) < SCORING_VERSION;
  const scoring = {};
  for (const c of CATEGORIES) scoring[c.id] = normalizeScoring(value.scoring?.[c.id], c.id, migrate);
  return {
    exportDate: value.exportDate || today(),
    formats: Array.isArray(value.formats) && value.formats.length ? value.formats : base.formats,
    tables: Array.isArray(value.tables) ? value.tables.map(table => ({ ...table, players: Array.from({ length: 10 }, (_, i) => ({ ...emptyPlayer(), ...(table.players?.[i] || {}) })) })) : [],
    guests: Array.isArray(value.guests) ? value.guests.filter(Boolean).map(String) : [],
    scoring,
    scoringVersion: SCORING_VERSION,
    scoringEditorCount: value.scoringEditorCount || { sng: "6", sngTurbo: "6" }
  };
}
let state;
function loadState() { try { const raw = localStorage.getItem(STORAGE_KEY); if (raw) return normalizeState(JSON.parse(raw)); } catch (e) { console.warn(e); } return freshState(); }
state = loadState();
function updateBadges() {
  const tables = $("#badge-tables"), summary = $("#badge-summary"); if (!tables || !summary) return;
  tables.hidden = !state.tables.length; tables.textContent = state.tables.length;
  const n = state.tables.length ? validate().length : 0;
  summary.hidden = !state.tables.length; summary.textContent = n ? n : "✓"; summary.classList.toggle("ok", !n);
  summary.title = n ? `${n} point(s) à corriger` : "Prêt à exporter";
}
function saveState() { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); const el = $("#save-status"); if (el) el.textContent = `Sauvegardé à ${new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}`; updateBadges(); } catch { toast("Sauvegarde locale impossible. Télécharge une sauvegarde de secours."); } }
function toast(message) { const node = $("#toast"); node.textContent = message; node.style.display = "block"; clearTimeout(toast.timer); toast.timer = setTimeout(() => node.style.display = "none", 3600); }
function esc(v) { return String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]); }
function categoryOptions(selected) { return CATEGORIES.map(c => `<option value="${c.id}" ${c.id === selected ? "selected" : ""}>${c.label}</option>`).join(""); }
function memberOptions(selected = "", names = adherents, placeholder = "— Choisir —") { return `<option value="">${placeholder}</option>${names.map(n => `<option value="${esc(n)}" ${n === selected ? "selected" : ""}>${esc(n)}${isGuest(n) ? " (invité)" : ""}</option>`).join("")}`; }
function setView(view) { document.querySelectorAll(".view").forEach(s => s.classList.toggle("hidden", s.id !== `view-${view}`)); document.querySelectorAll(".tab").forEach(b => b.classList.toggle("active", b.dataset.view === view)); if (view === "tables") renderTables(); if (view === "summary") renderSummary(); }

/* ---------- Adhérents et invités ---------- */
const norm = s => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
function isGuest(name) { return Boolean(name) && state.guests.includes(name) && !adherents.includes(name); }
function allNames() { return [...new Set([...adherents, ...state.guests])].sort((a, b) => a.localeCompare(b, "fr")); }
function findName(text) { const t = norm(text); return allNames().find(n => norm(n) === t) || ""; }
function nextGuestName() { let i = 1; while (findName(`Invité ${i}`)) i++; return `Invité ${i}`; }
function addGuest(name) {
  const pseudo = String(name || "").trim().replace(/\s+/g, " ").slice(0, 40) || nextGuestName();
  const existing = findName(pseudo);
  if (existing) return existing;
  state.guests.push(pseudo);
  return pseudo;
}
function renameEverywhere(oldName, newName) {
  state.formats.forEach(f => { f.selected = (f.selected || []).map(n => n === oldName ? newName : n); });
  state.tables.forEach(t => t.players.forEach(p => { if (p.name === oldName) p.name = newName; if (p.hitman === oldName) p.hitman = newName; }));
}
function guestUsage(name) {
  return state.formats.some(f => (f.selected || []).includes(name)) || state.tables.some(t => t.players.some(p => p.name === name));
}
function renderGuests() {
  const root = $("#guests-list");
  if (!state.guests.length) { root.innerHTML = '<p class="hint">Aucun invité pour cette soirée.</p>'; return; }
  root.innerHTML = `<div class="guest-list">${state.guests.map(g => `<div class="guest-item" data-guest="${esc(g)}"><span class="guest-tag static">invité</span><input aria-label="Pseudo de l'invité" value="${esc(g)}" maxlength="40" data-guest-rename><button class="button danger small" type="button" data-action="remove-guest">Retirer</button></div>`).join("")}</div>`;
}

/* ---------- Champ de saisie avec suggestions ---------- */
// ctx : "format:<formatId>:<index>" ou "table:<tableId>:<playerId>"
function comboHTML(ctx, value, placeholder = "Taper un nom…") {
  const guest = isGuest(value);
  return `<div class="combo${guest ? " is-guest" : ""}"><input class="combo-input" type="text" autocomplete="off" spellcheck="false" data-combo="${esc(ctx)}" value="${esc(value)}" data-current="${esc(value)}" placeholder="${esc(placeholder)}" role="combobox" aria-autocomplete="list" aria-expanded="false">${guest ? '<span class="guest-tag">invité</span>' : ""}</div>`;
}
function takenNames(ctx) {
  const [kind, a, b] = ctx.split(":");
  if (kind === "format") { const f = state.formats.find(x => x.id === a); return (f?.selected || []).filter((n, i) => n && i !== Number(b)); }
  const t = state.tables.find(x => x.id === a); return (t?.players || []).filter(p => p.name && p.id !== b).map(p => p.name);
}
function suggestions(input) {
  const text = norm(input.value), taken = new Set(takenNames(input.dataset.combo));
  const pool = allNames().filter(n => !taken.has(n));
  const starts = [], contains = [];
  for (const n of pool) { const k = norm(n); if (!text || k.startsWith(text)) starts.push(n); else if (k.includes(text)) contains.push(n); }
  const items = [...starts, ...contains].slice(0, 8).map(n => ({ kind: "name", name: n }));
  const raw = input.value.trim();
  if (raw && !findName(raw)) items.push({ kind: "guest", name: raw });
  items.push({ kind: "newGuest" });
  return items;
}
let combo = null; // { input, list, items, active }
let rendering = false;
// Remplace le contenu d'une zone sans déclencher le « blur » du champ de saisie qu'elle contient.
function setHTML(root, html) {
  rendering = true;
  try {
    if (combo && root.contains(combo.input)) closeCombo();
    if (root.contains(document.activeElement)) document.activeElement.blur();
    root.innerHTML = html;
  } finally { rendering = false; }
}
function closeCombo(restore = false) {
  if (!combo) return;
  if (restore) combo.input.value = combo.input.dataset.current || "";
  combo.list.remove(); combo.input.setAttribute("aria-expanded", "false"); combo = null;
}
function openCombo(input) {
  if (combo && combo.input !== input) closeCombo(true);
  if (!combo) { const list = document.createElement("ul"); list.className = "combo-list"; list.setAttribute("role", "listbox"); input.parentElement.appendChild(list); combo = { input, list, items: [], active: 0 }; input.setAttribute("aria-expanded", "true"); }
  combo.items = suggestions(input);
  combo.active = Math.min(combo.active, combo.items.length - 1);
  if (input.value.trim() && combo.items[0]?.kind === "name") combo.active = 0;
  drawCombo();
}
function drawCombo() {
  const { list, items, active } = combo;
  list.innerHTML = items.map((it, i) => {
    const cls = `combo-item${i === active ? " active" : ""}${it.kind !== "name" ? " combo-guest" : ""}`;
    const label = it.kind === "name" ? `${esc(it.name)}${isGuest(it.name) ? ' <span class="guest-tag static">invité</span>' : ""}`
      : it.kind === "guest" ? `+ Ajouter « ${esc(it.name)} » comme invité`
      : "+ Nouvel invité (pseudo provisoire)";
    return `<li class="${cls}" role="option" data-index="${i}">${label}</li>`;
  }).join("");
  list.querySelector(".active")?.scrollIntoView({ block: "nearest" });
}
function chooseItem(item) {
  const input = combo.input, ctx = input.dataset.combo;
  const name = item.kind === "name" ? item.name : addGuest(item.kind === "guest" ? item.name : "");
  closeCombo();
  commitName(ctx, name, true);
  if (item.kind !== "name") renderGuests();
}
function commitTyped(input) {
  const raw = input.value.trim();
  if (!raw) { if (input.dataset.current) commitName(input.dataset.combo, "", false); return; }
  const match = findName(raw);
  if (match && !takenNames(input.dataset.combo).includes(match)) { if (match !== input.dataset.current) commitName(input.dataset.combo, match, false); else input.value = match; }
  else { input.value = input.dataset.current || ""; if (match) toast(`${match} est déjà sélectionné.`); }
}
function commitName(ctx, name, moveNext) {
  const [kind, a, b] = ctx.split(":");
  if (kind === "format") {
    const f = state.formats.find(x => x.id === a); if (!f) return;
    f.selected[Number(b)] = name; saveState(); renderFormats();
    if (moveNext && name) {
      const next = [...document.querySelectorAll(`[data-format-id="${a}"] .combo-input`)].find(el => !el.value);
      next?.focus();
    }
    return;
  }
  const t = state.tables.find(x => x.id === a), p = t?.players.find(x => x.id === b); if (!p) return;
  const old = p.name;
  p.name = name;
  if (!name) { p.rank = ""; p.hitman = ""; p.cashPoints = ""; p.caves = 1; }
  t.players.forEach(o => { if (old && o.hitman === old && o.id !== p.id) o.hitman = name; });
  if (name && Number(p.rank) === 1) p.hitman = name;
  if (t.category === "cash") t.forceValid = false;
  saveState(); renderTables();
  if (moveNext && name) document.querySelector(`[data-table-id="${a}"] .empty-seat .combo-input`)?.focus();
}
document.addEventListener("focusin", e => { if (e.target.matches?.(".combo-input")) { e.target.select(); openCombo(e.target); } });
document.addEventListener("input", e => { if (e.target.matches?.(".combo-input")) { if (combo) combo.active = 0; openCombo(e.target); } });
document.addEventListener("focusout", e => {
  if (rendering || !e.target.matches?.(".combo-input") || combo?.input !== e.target) return;
  const input = e.target, nextCtx = e.relatedTarget?.dataset?.combo;
  closeCombo(); commitTyped(input);
  // Si le rendu a recréé le champ vers lequel on allait, on lui redonne le focus.
  if (nextCtx && !document.activeElement?.matches?.(".combo-input")) [...document.querySelectorAll(".combo-input")].find(el => el.dataset.combo === nextCtx)?.focus();
});
document.addEventListener("mousedown", e => { const li = e.target.closest?.(".combo-item"); if (li && combo) { e.preventDefault(); chooseItem(combo.items[Number(li.dataset.index)]); } });
document.addEventListener("keydown", e => {
  if (!e.target.matches?.(".combo-input")) return;
  if (!combo) { if (["ArrowDown", "ArrowUp"].includes(e.key)) openCombo(e.target); return; }
  if (e.key === "ArrowDown") { e.preventDefault(); combo.active = (combo.active + 1) % combo.items.length; drawCombo(); }
  else if (e.key === "ArrowUp") { e.preventDefault(); combo.active = (combo.active - 1 + combo.items.length) % combo.items.length; drawCombo(); }
  else if (e.key === "Enter") { e.preventDefault(); const it = combo.items[combo.active]; if (it) chooseItem(it); }
  else if (e.key === "Escape") { e.preventDefault(); closeCombo(true); }
  else if (e.key === "Tab") { const it = combo.items[combo.active]; if (e.target.value.trim() && it?.kind === "name") e.target.value = it.name; }
});

/* ---------- Préparation ---------- */
function renderFormats() {
  $("#format-count").value = state.formats.length;
  setHTML($("#formats-config"), `<div class="format-grid">${state.formats.map((f, ix) => {
    const count = Math.max(1, Math.min(100, Number(f.playerCount) || 1));
    f.selected = Array.from({ length: count }, (_, i) => f.selected?.[i] || "");
    const filled = f.selected.filter(Boolean).length;
    return `<article class="format-card" data-format-id="${f.id}"><h3>Format ${ix + 1} <span class="table-meta">· ${filled}/${count} joueurs</span></h3><div class="field-grid"><label class="field-label">Nom du jeu<input data-format-field="name" value="${esc(f.name)}" maxlength="60"></label><label class="field-label">Catégorie<select data-format-field="category">${categoryOptions(f.category)}</select></label><label class="field-label">Joueurs à répartir<input data-format-field="playerCount" type="number" min="1" max="100" value="${count}"></label><label class="field-label">Nombre de tables<input data-format-field="tableCount" type="number" min="1" max="20" value="${Math.max(1, Number(f.tableCount) || 1)}"></label></div><div class="player-picks">${f.selected.map((n, i) => `<div class="pick"><span class="pick-num">${i + 1}</span>${comboHTML(`format:${f.id}:${i}`, n)}</div>`).join("")}</div></article>`;
  }).join("")}</div>`);
}
function getScoringConfig(category, count, create = false) {
  const c = state.scoring[category];
  if (!c.byPlayerCount) c.byPlayerCount = {};
  if (!c.byPlayerCount[count] && create) c.byPlayerCount[count] = newPlayerCountScoring(category, count);
  return c.byPlayerCount[count];
}
function renderScoring() {
  $("#scoring-config").innerHTML = ["sng", "sngTurbo"].map(id => {
    const label = CATEGORIES.find(c => c.id === id).label;
    const config = state.scoring[id];
    const chosen = String(state.scoringEditorCount?.[id] || Object.keys(config.byPlayerCount)[0] || "6");
    const counts = [...new Set([...Object.keys(config.byPlayerCount), ...Array.from({ length: 9 }, (_, i) => String(i + 2))])].sort((a, b) => Number(a) - Number(b));
    const current = config.byPlayerCount[chosen];
    const hasDefault = Boolean(defaultScoringFor(id, chosen));
    return `<div class="scoring-category" data-scoring-category="${id}"><h4>${label}</h4><div class="scoring-count-controls"><label class="field-label">Nombre de joueurs<select data-editor-count="${id}">${counts.map(n => `<option value="${n}" ${n === chosen ? "selected" : ""}>${n} joueurs${config.byPlayerCount[n] ? "" : " (à configurer)"}</option>`).join("")}</select></label><button class="button secondary small" type="button" data-action="add-scoring-count" data-category="${id}" data-count="${chosen}" ${current ? "disabled" : ""}>${current ? "Barème configuré" : "Créer ce barème"}</button></div>${current ? `<label class="field-label">Points par kill<input type="number" min="0" step="1" data-kill-points value="${Number(current.killPoints) || 0}"></label><label class="check-label"><input type="checkbox" data-winner-self-kill ${current.winnerSelfKill !== false ? "checked" : ""}> Le vainqueur récupère son propre kill (1re place)</label><div class="rank-rules">${current.ranks.map((rule, i) => `<div class="rank-rule"><span>Place ${i + 1}</span><select data-rank-type="${i}" aria-label="Type de points place ${i + 1}"><option value="fixed" ${rule.type === "fixed" ? "selected" : ""}>Points fixes</option><option value="perPlayer" ${rule.type === "perPlayer" ? "selected" : ""}>Points × joueurs</option></select><input aria-label="Valeur place ${i + 1}" type="number" min="0" step="1" data-rank-value="${i}" value="${Number(rule.value) || 0}"></div>`).join("")}</div><div class="actions wrap left">${hasDefault ? `<button class="button secondary small" type="button" data-action="reset-scoring-count" data-category="${id}" data-count="${chosen}">Rétablir le barème par défaut</button>` : ""}<button class="button secondary small" type="button" data-action="remove-scoring-count" data-category="${id}" data-count="${chosen}">Supprimer ce barème</button></div>` : `<p class="hint">Aucun barème n'est encore défini pour ${chosen} joueurs. Clique sur « Créer ce barème » pour le configurer.</p>`}</div>`;
  }).join("") + `<div class="scoring-category"><h4>Cash</h4><p class="hint">Points saisis manuellement pour chaque joueur. Une recave (2 caves) ajoute 100 points au total attendu de la table et entraîne un malus de 100 points pour le joueur.</p></div>`;
}
function shuffle(items) { const a = [...items]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function makePlayers(names = []) { const p = Array.from({ length: 10 }, emptyPlayer); names.forEach((name, i) => { if (p[i]) p[i].name = name; }); return p; }
function generateTables() {
  const created = [];
  for (const f of state.formats) {
    const count = Number(f.playerCount), tableCount = Number(f.tableCount), selected = (f.selected || []).slice(0, count).filter(Boolean);
    if (!Number.isInteger(count) || count < 1 || !Number.isInteger(tableCount) || tableCount < 1) return toast(`Vérifie les nombres pour ${f.name}.`);
    if (selected.length !== count) return toast(`Sélectionne ${count} joueurs pour ${f.name} (actuellement ${selected.length}).`);
    if (new Set(selected).size !== selected.length) return toast(`Un joueur est sélectionné plusieurs fois dans ${f.name}.`);
    if (selected.length > tableCount * 10) return toast(`${f.name} dépasse la capacité maximale des tables.`);
    const groups = Array.from({ length: tableCount }, () => []); shuffle(selected).forEach((n, i) => groups[i % tableCount].push(n));
    groups.forEach((names, i) => created.push({ id: uid(), name: `${f.name} - Table ${i + 1}`, formatName: f.name, category: f.category, manual: false, players: makePlayers(names) }));
  }
  state.tables = created; saveState(); renderTables(); setView("tables"); toast("Tables générées.");
}

/* ---------- Tables ---------- */
function visiblePlayers(table) { const occupied = table.players.filter(p => p.name); const firstEmpty = table.players.find(p => !p.name); return firstEmpty ? [...occupied, firstEmpty] : occupied; }
function cashStatus(table) {
  const present = table.players.filter(p => p.name);
  const entered = cashEnteredTotal(table), expected = cashExpectedTotal(table);
  const missing = present.some(p => p.cashPoints === "" || !Number.isFinite(Number(p.cashPoints)));
  const recaves = present.filter(p => Number(p.caves) === 2).length;
  return { entered, expected, missing, recaves, ok: !missing && Math.abs(entered - expected) < 1e-9 };
}
function cashCheckHTML(table) {
  const s = cashStatus(table);
  const detail = s.recaves ? ` <span class="cash-detail">(${s.expected / 100 - s.recaves} × 100 + ${s.recaves} recave${s.recaves > 1 ? "s" : ""})</span>` : "";
  if (s.ok) return `<div class="cash-check valid">Points : <strong>${s.entered}</strong> / ${s.expected}${detail}</div>`;
  if (table.forceValid) return `<div class="cash-check forced">Écart validé manuellement : <strong>${s.entered}</strong> / ${s.expected}${detail} <button class="link-button" data-action="unforce-cash">Annuler</button></div>`;
  return `<div class="cash-check invalid">Points : <strong>${s.entered}</strong> / ${s.expected}${detail}${s.missing ? " · points manquants" : ""} <button class="button secondary small" data-action="force-cash">Valider malgré l'écart</button></div>`;
}
function renderTables() {
  const root = $("#tables-list");
  if (!state.tables.length) { return setHTML(root, '<div class="panel"><p>Aucune table. Configure les formats puis génère les SnG, ou ajoute une table manuelle.</p></div>'); }
  setHTML(root, `<div class="tables-grid">${state.tables.map(table => {
    table.players ||= makePlayers(); const present = table.players.filter(p => p.name); const cash = table.category === "cash"; const displayed = visiblePlayers(table);
    return `<article class="table-card" data-table-id="${table.id}"><div class="table-title"><h3>${esc(table.name)} <span class="badge cat-${table.category}">${esc(CATEGORIES.find(c => c.id === table.category)?.label || "")}</span> <span class="table-meta">${present.length}/10</span></h3><div class="table-actions"><button class="button secondary small" data-action="add-player">+ Joueur</button><button class="button danger small" data-action="remove-table">Supprimer</button></div></div>
    <div class="table-settings"><label>Nom<input data-table-field="name" value="${esc(table.name)}" maxlength="80"></label><label>Catégorie<select data-table-field="category">${categoryOptions(table.category)}</select></label></div>
    ${cash ? cashCheckHTML(table) : ""}
    <div class="player-list">${displayed.map((p, ix) => {
      const occupied = Boolean(p.name); const maxRank = Math.max(1, present.length); const earned = calculatePoints(table, p, state.scoring);
      const nameField = `<div class="player-name">${comboHTML(`table:${table.id}:${p.id}`, p.name, occupied ? "Taper un nom…" : "+ Ajouter un joueur…")}</div>`;
      return `<div class="player-row ${occupied ? "occupied" : "empty-seat"}${cash ? " cash-row" : ""}" data-player-id="${p.id}"><span class="seat">${occupied ? ix + 1 : `+${present.length + 1}`}</span>${nameField}${!occupied ? "" : cash ? `<label><select aria-label="Caves" data-player-field="caves"><option value="1" ${Number(p.caves) !== 2 ? "selected" : ""}>1 cave</option><option value="2" ${Number(p.caves) === 2 ? "selected" : ""}>Recave (−100)</option></select></label><label><input aria-label="Points saisis" data-player-field="cashPoints" type="number" step="0.25" inputmode="decimal" value="${esc(p.cashPoints)}"></label><div class="points-output"><strong>${earned}</strong></div>` : `<label><select aria-label="Place finale" data-player-field="rank"><option value="">Place…</option>${Array.from({ length: maxRank }, (_, i) => i + 1).map(n => `<option value="${n}" ${String(n) === String(p.rank) ? "selected" : ""}>${n}</option>`).join("")}</select></label><label><select aria-label="Hitman" data-player-field="hitman">${memberOptions(p.hitman, present.map(other => other.name).filter(n => n !== p.name || Number(p.rank) === 1), "Hitman…")}</select></label><div class="points-output"><strong>${earned}</strong></div>`}</div>`;
    }).join("")}</div></article>`;
  }).join("")}</div>`);
}
function addManualTable() { state.tables.push({ id: uid(), name: `Table manuelle ${state.tables.filter(t => t.manual).length + 1}`, formatName: "Table manuelle", category: "sng", manual: true, players: makePlayers() }); saveState(); renderTables(); toast("Table manuelle ajoutée."); }

/* ---------- Vérification ---------- */
function validate() {
  const errors = [];
  state.tables.forEach(table => {
    const players = table.players.filter(p => p.name);
    if (!players.length) { errors.push(`${table.name} : aucun joueur renseigné.`); return; }
    if (new Set(players.map(p => p.name)).size !== players.length) errors.push(`${table.name} : un joueur apparaît plusieurs fois.`);
    if (table.category === "cash") {
      if (players.some(p => ![1, 2].includes(Number(p.caves)))) errors.push(`${table.name} : indique 1 cave ou une recave pour chaque joueur.`);
      const s = cashStatus(table);
      if (!s.ok && !table.forceValid) {
        if (s.missing) errors.push({ table: table.id, text: `${table.name} : des points cash manquent.` });
        if (Math.abs(s.entered - s.expected) >= 1e-9) errors.push({ table: table.id, text: `${table.name} : le total saisi est ${s.entered}, attendu ${s.expected} points${s.recaves ? ` (recaves comprises)` : ""}.` });
      }
      return;
    }
    if (!getScoringConfig(table.category, String(players.length))) errors.push(`${table.name} : aucun barème défini pour ${players.length} joueurs.`);
    if (players.some(p => !p.rank)) errors.push(`${table.name} : une ou plusieurs places finales manquent.`);
    const ranks = players.map(p => p.rank).filter(Boolean); if (new Set(ranks).size !== ranks.length) errors.push(`${table.name} : une place finale est attribuée plusieurs fois.`);
    if (players.some(p => !p.hitman)) errors.push(`${table.name} : un ou plusieurs Hitman manquent.`);
    if (players.some(p => p.rank && Number(p.rank) > players.length)) errors.push(`${table.name} : une place dépasse le nombre de joueurs.`);
    if (players.some(p => p.hitman && !players.some(other => other.name === p.hitman))) errors.push(`${table.name} : un Hitman ne fait pas partie des joueurs de la table.`);
    if (players.some(p => Number(p.rank) === 1 && p.hitman !== p.name)) errors.push(`${table.name} : le vainqueur doit être son propre Hitman.`);
  });
  if (!state.tables.length) errors.push("Aucune table n'a été créée.");
  return errors;
}
function renderSummary() {
  const errors = validate(), box = $("#validation-message"); box.classList.toggle("errors", errors.length > 0);
  const forcedTables = state.tables.filter(t => t.category === "cash" && t.forceValid && !cashStatus(t).ok);
  const seen = new Set();
  const items = errors.map(e => {
    if (typeof e === "string") return `<li>${esc(e)}</li>`;
    const button = seen.has(e.table) ? "" : ` <button class="button secondary small" data-action="force-cash" data-table="${e.table}">Valider malgré l'écart</button>`;
    seen.add(e.table);
    return `<li>${esc(e.text)}${button}</li>`;
  }).join("");
  box.innerHTML = errors.length
    ? `<strong>Vérification : ${errors.length} point(s) à corriger</strong><ul>${items}</ul><p>Retourne dans « Tables et résultats », corrige les lignes concernées puis actualise le contrôle. Pour une table cash, tu peux aussi valider la feuille malgré l'écart.</p>`
    : `<strong>Vérification réussie</strong><p>Les résultats sont complets. Tu peux exporter les CSV.</p>${forcedTables.length ? `<p class="forced-note">Écart cash validé manuellement : ${forcedTables.map(t => esc(t.name)).join(", ")}.</p>` : ""}`;
  $("#export-csv").disabled = errors.length > 0;
  $("#export-date").value = state.exportDate || today();
  $("#summary-content").innerHTML = state.tables.map(t => { const players = t.players.filter(p => p.name); const cash = t.category === "cash"; return `<div class="summary-table panel"><h3>${esc(t.name)} <span class="badge cat-${t.category}">${esc(CATEGORIES.find(c => c.id === t.category)?.label || "")}</span> <span class="badge">${players.length} joueur(s)</span></h3><div class="table-scroll"><table><thead><tr><th>Place</th><th>Joueur</th>${cash ? "<th>Caves</th>" : ""}<th>Points</th><th>Hitman</th></tr></thead><tbody>${[...players].sort((a, b) => cash ? calculatePoints(t, b, state.scoring) - calculatePoints(t, a, state.scoring) : Number(a.rank || 999) - Number(b.rank || 999)).map(p => `<tr><td>${cash ? "—" : esc(p.rank || "—")}</td><td>${esc(p.name)}${isGuest(p.name) ? ' <span class="guest-tag static">invité</span>' : ""}</td>${cash ? `<td>${Number(p.caves) === 2 ? "Recave" : "1"}</td>` : ""}<td>${calculatePoints(t, p, state.scoring)}</td><td>${cash ? "" : esc(p.hitman || "—")}</td></tr>`).join("")}</tbody></table></div></div>`; }).join("") || "<p>Aucun résultat à afficher.</p>";
}
function forceCash(table) {
  const s = cashStatus(table);
  const msg = `Valider « ${table.name} » malgré l'écart ?\n\nTotal saisi : ${s.entered}\nTotal attendu : ${s.expected}${s.missing ? "\nDes points manquent : ils seront comptés comme 0." : ""}\n\nLes points seront exportés tels qu'ils sont saisis.`;
  if (!confirm(msg)) return false;
  table.forceValid = true; saveState(); return true;
}
function downloadBackup() { const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), state }, null, 2)], { type: "application/json" }); const url = URL.createObjectURL(blob); const a = document.createElement("a"); a.href = url; a.download = `CPRM_sauvegarde_${today()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
function exportAll() { const errors = validate(); if (errors.length) return toast("Corrige les erreurs avant l'export."); const date = $("#export-date").value; if (!date) return toast("Choisis la date de la soirée avant l'export."); state.exportDate = date; saveState(); const counts = {}; state.tables.forEach((t, i) => { const key = `${t.formatName || t.name}|${t.category}`; counts[key] = (counts[key] || 0) + 1; const tableNumber = counts[key]; setTimeout(() => downloadTableCSV(t, date.slice(2), tableNumber, state.scoring, isGuest), i * 300); }); toast(`${state.tables.length} export(s) CSV lancé(s). Autorise les téléchargements multiples si nécessaire.`); }

/* ---------- Événements ---------- */
$("#build-formats").addEventListener("click", () => { const count = Math.max(1, Math.min(12, Number($("#format-count").value) || 1)), old = state.formats; state.formats = Array.from({ length: count }, (_, i) => old[i] || { id: uid(), name: `SnG ${i + 1}`, category: "sng", playerCount: 6, tableCount: 1, selected: [] }); state.formats.forEach((f, i) => { if (!f.name) f.name = `SnG ${i + 1}`; }); saveState(); renderFormats(); });
$("#formats-config").addEventListener("change", e => { const card = e.target.closest("[data-format-id]"); if (!card || !e.target.dataset.formatField) return; const f = state.formats.find(x => x.id === card.dataset.formatId); if (!f) return; const field = e.target.dataset.formatField; f[field] = ["playerCount", "tableCount"].includes(field) ? Math.max(1, Number(e.target.value) || 1) : e.target.value; if (field === "playerCount") f.selected = Array.from({ length: Math.min(100, f[field]) }, (_, i) => f.selected?.[i] || ""); saveState(); renderFormats(); });
$("#add-guest").addEventListener("click", () => { const input = $("#guest-name"); const before = state.guests.length; const name = addGuest(input.value); input.value = ""; saveState(); renderGuests(); toast(state.guests.length > before ? `Invité « ${name} » ajouté. Il apparaît maintenant dans les suggestions.` : `« ${name} » existe déjà.`); });
$("#guest-name").addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); $("#add-guest").click(); } });
$("#guests-list").addEventListener("change", e => {
  if (!e.target.matches("[data-guest-rename]")) return;
  const oldName = e.target.closest("[data-guest]").dataset.guest, newName = e.target.value.trim().replace(/\s+/g, " ").slice(0, 40);
  if (!newName || newName === oldName) { e.target.value = oldName; return; }
  const clash = findName(newName);
  if (clash && clash !== oldName) { e.target.value = oldName; return toast(`Le nom « ${clash} » est déjà utilisé.`); }
  state.guests = state.guests.map(g => g === oldName ? newName : g); renameEverywhere(oldName, newName);
  saveState(); renderGuests(); renderFormats(); renderTables(); toast(`Invité renommé en « ${newName} ».`);
});
$("#guests-list").addEventListener("click", e => {
  const b = e.target.closest("button[data-action='remove-guest']"); if (!b) return;
  const name = b.closest("[data-guest]").dataset.guest;
  if (guestUsage(name) && !confirm(`« ${name} » est utilisé dans un format ou une table. Le retirer partout ?`)) return;
  state.guests = state.guests.filter(g => g !== name);
  state.formats.forEach(f => { f.selected = (f.selected || []).map(n => n === name ? "" : n); });
  state.tables.forEach(t => t.players.forEach(p => { if (p.hitman === name) p.hitman = ""; if (p.name === name) Object.assign(p, { name: "", rank: "", hitman: "", cashPoints: "", caves: 1 }); }));
  saveState(); renderGuests(); renderFormats(); renderTables();
});
function saveCurrentScoringInputs() {
  document.querySelectorAll("[data-scoring-category]").forEach(node => {
    const id = node.dataset.scoringCategory, count = String(state.scoringEditorCount?.[id] || "6");
    const config = getScoringConfig(id, count, false);
    if (!config) return;
    config.killPoints = Math.max(0, Number(node.querySelector("[data-kill-points]")?.value) || 0);
    config.winnerSelfKill = node.querySelector("[data-winner-self-kill]")?.checked !== false;
    config.ranks = [...node.querySelectorAll("[data-rank-value]")].map((input, i) => ({
      type: node.querySelector(`[data-rank-type="${i}"]`).value,
      value: Math.max(0, Number(input.value) || 0)
    }));
  });
}
$("#scoring-config").addEventListener("change", e => { const id = e.target.dataset.editorCount; if (id) { saveCurrentScoringInputs(); state.scoringEditorCount ||= {}; state.scoringEditorCount[id] = e.target.value; saveState(); renderScoring(); } });
$("#scoring-config").addEventListener("click", e => {
  const b = e.target.closest("button[data-action]"); if (!b) return; saveCurrentScoringInputs();
  const id = b.dataset.category, count = b.dataset.count, label = CATEGORIES.find(c => c.id === id).label;
  if (b.dataset.action === "add-scoring-count") { getScoringConfig(id, count, true); state.scoringEditorCount ||= {}; state.scoringEditorCount[id] = count; }
  if (b.dataset.action === "reset-scoring-count") { if (!confirm(`Rétablir le barème par défaut ${label} à ${count} joueurs ?`)) return; state.scoring[id].byPlayerCount[count] = defaultScoringFor(id, count); }
  if (b.dataset.action === "remove-scoring-count") { if (!confirm(`Supprimer le barème ${count} joueurs pour ${label} ?`)) return; delete state.scoring[id].byPlayerCount[count]; state.scoringEditorCount[id] = Object.keys(state.scoring[id].byPlayerCount)[0] || "6"; }
  saveState(); renderScoring();
});
$("#save-scoring").addEventListener("click", () => { saveCurrentScoringInputs(); saveState(); renderTables(); renderSummary(); toast("Barèmes enregistrés."); });
$("#generate-tables").addEventListener("click", () => { if (state.tables.length && !confirm("Remplacer les tables existantes et leurs résultats ?")) return; generateTables(); });
$("#tables-list").addEventListener("change", e => {
  if (e.target.matches(".combo-input")) return;
  const tn = e.target.closest("[data-table-id]"); if (!tn) return; const t = state.tables.find(x => x.id === tn.dataset.tableId); if (!t) return;
  if (e.target.dataset.tableField) { t[e.target.dataset.tableField] = e.target.value; saveState(); renderTables(); return; }
  const pn = e.target.closest("[data-player-id]"); if (!pn) return; const p = t.players.find(x => x.id === pn.dataset.playerId); if (!p) return;
  const field = e.target.dataset.playerField; if (!field) return;
  p[field] = e.target.value;
  if (field === "rank" && Number(p.rank) === 1 && p.name) p.hitman = p.name; else if (field === "rank" && p.hitman === p.name) p.hitman = "";
  if (field === "caves") t.forceValid = false;
  saveState(); renderTables();
});
$("#tables-list").addEventListener("input", e => {
  if (e.target.dataset.playerField !== "cashPoints") return;
  const tn = e.target.closest("[data-table-id]"), pn = e.target.closest("[data-player-id]");
  const t = state.tables.find(x => x.id === tn?.dataset.tableId), p = t?.players.find(x => x.id === pn?.dataset.playerId); if (!t || !p) return;
  p.cashPoints = e.target.value; t.forceValid = false; saveState();
  // Mise à jour ciblée pour ne pas perdre le focus pendant la saisie.
  pn.querySelector(".points-output strong").textContent = calculatePoints(t, p, state.scoring);
  tn.querySelector(".cash-check").outerHTML = cashCheckHTML(t);
});
$("#tables-list").addEventListener("click", e => {
  const b = e.target.closest("button[data-action]"); if (!b) return; const tn = b.closest("[data-table-id]"), t = state.tables.find(x => x.id === tn?.dataset.tableId); if (!t) return;
  if (b.dataset.action === "remove-table") { if (!confirm(`Supprimer « ${t.name} » et ses résultats ?`)) return; state.tables = state.tables.filter(x => x.id !== t.id); saveState(); renderTables(); }
  if (b.dataset.action === "add-player") { const empty = t.players.find(p => !p.name); if (!empty) return toast("Cette table contient déjà 10 joueurs."); tn.querySelector(`[data-player-id="${empty.id}"] .combo-input`)?.focus(); }
  if (b.dataset.action === "force-cash") { if (forceCash(t)) renderTables(); }
  if (b.dataset.action === "unforce-cash") { t.forceValid = false; saveState(); renderTables(); }
});
$("#validation-message").addEventListener("click", e => { const b = e.target.closest("button[data-action='force-cash']"); if (!b) return; const t = state.tables.find(x => x.id === b.dataset.table); if (t && forceCash(t)) renderSummary(); });
$("#add-table").addEventListener("click", addManualTable); $("#refresh-summary").addEventListener("click", () => { saveState(); renderSummary(); }); $("#export-csv").addEventListener("click", exportAll); $("#export-date").addEventListener("change", e => { state.exportDate = e.target.value; saveState(); }); $("#download-backup").addEventListener("click", downloadBackup);
$("#restore-backup").addEventListener("change", async e => { const file = e.target.files?.[0]; if (!file) return; try { const parsed = JSON.parse(await file.text()); if (!confirm("Remplacer la soirée actuelle par cette sauvegarde ?")) return; state = normalizeState(parsed.state || parsed); saveState(); renderAll(); toast("Sauvegarde restaurée."); } catch { toast("Fichier de sauvegarde invalide."); } e.target.value = ""; });
$("#new-session").addEventListener("click", () => { if (!confirm("Effacer la soirée et tous les résultats sauvegardés ? (les barèmes sont conservés)")) return; const scoring = state.scoring; state = freshState(); state.scoring = scoring; saveState(); renderAll(); setView("setup"); toast("Nouvelle soirée prête."); });
document.querySelectorAll(".tab").forEach(b => b.addEventListener("click", () => setView(b.dataset.view)));
document.querySelectorAll("[data-goto]").forEach(b => b.addEventListener("click", () => { setView(b.dataset.goto); window.scrollTo({ top: 0, behavior: "smooth" }); })); window.addEventListener("beforeunload", saveState);
function renderAll() { renderFormats(); renderGuests(); renderScoring(); renderTables(); renderSummary(); updateBadges(); }
function parseAdherentsCSV(text) {
  return text.replace(/^﻿/, "").split(/\r?\n/).map(line => line.trim()).filter(Boolean).map(line => {
    // La liste utilise une seule colonne Name ; accepte aussi les noms entre guillemets.
    let name = line.split(",")[0].trim();
    if (name.startsWith('"') && name.endsWith('"')) name = name.slice(1, -1).replace(/""/g, '"');
    return name;
  }).filter(name => name && !/^name$/i.test(name));
}
async function loadAdherents() {
  for (const path of ["data/adherents.csv", "../csv/adherents.csv"]) {
    try { const r = await fetch(path, { cache: "no-store" }); if (r.ok) return parseAdherentsCSV(await r.text()); } catch { /* chemin suivant */ }
  }
  throw new Error("introuvable");
}
async function init() { try { adherents = [...new Set(await loadAdherents())].sort((a, b) => a.localeCompare(b, "fr")); } catch { adherents = []; toast("Impossible de charger data/adherents.csv. Lance le projet avec Live Server."); } renderAll(); saveState(); }
init();
