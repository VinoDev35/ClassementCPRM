function csvEscape(value) {
  const text = String(value ?? "");
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}
export function safeFilename(name) {
  return String(name).normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-zA-Z0-9_-]+/g, "_").replace(/^_+|_+$/g, "") || "JEU";
}
// `isGuest(name)` indique si un nom correspond à un invité : il est alors exporté avec la mention « (invité) ».
export function downloadTableCSV(table, date, number, scoring, isGuest = () => false) {
  const label = name => (name && isGuest(name) ? `${name} (invité)` : name || "");
  const players = table.players.filter(player => player.name);
  const rows = [["Rank", "Name", "Points", "Hitman"]];
  for (const player of players) {
    rows.push([player.rank || "", label(player.name), calculatePoints(table, player, scoring), table.category === "cash" ? "" : label(player.hitman)]);
  }
  const csv = "﻿" + rows.map(row => row.map(csvEscape).join(",")).join("\r\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${date}_${safeFilename(table.formatName || table.name || table.category)}_${String(number).padStart(2, "0")}.csv`;
  document.body.appendChild(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function scoringConfig(table, scoring) {
  const count = table.players.filter(p => p.name).length;
  return { count, config: scoring[table.category]?.byPlayerCount?.[String(count)] };
}
export function rankPoints(table, player, scoring) {
  if (table.category === "cash" || !player.rank) return 0;
  const { count, config } = scoringConfig(table, scoring);
  const rule = config?.ranks?.[Number(player.rank) - 1];
  if (!rule) return 0;
  return Math.round(Number(rule.value || 0) * (rule.type === "perPlayer" ? count : 1));
}
// Nombre de kills : joueurs éliminés par ce joueur, plus le kill de la 1re place
// si le barème prévoit que le vainqueur récupère son propre kill.
export function killCount(table, player, scoring) {
  const kills = table.players.filter(other => other.name && other.id !== player.id && other.hitman === player.name).length;
  const selfKill = scoring && scoringConfig(table, scoring).config?.winnerSelfKill !== false
    && Number(player.rank) === 1 && player.hitman === player.name ? 1 : 0;
  return kills + selfKill;
}
// Total de jetons attendu en cash : 100 par cave achetée (une recave ajoute 100 jetons sur la table).
export function cashExpectedTotal(table) {
  return table.players.filter(p => p.name).reduce((sum, p) => sum + (Number(p.caves) === 2 ? 2 : 1) * 100, 0);
}
export function cashEnteredTotal(table) {
  return table.players.filter(p => p.name).reduce((sum, p) => sum + (Number(p.cashPoints) || 0), 0);
}
export function calculatePoints(table, player, scoring) {
  if (table.category === "cash") return (Number(player.cashPoints) || 0) - (Number(player.caves) === 2 ? 100 : 0);
  const { config } = scoringConfig(table, scoring);
  const killPoints = Number(config?.killPoints) || 0;
  return rankPoints(table, player, scoring) + killCount(table, player, scoring) * killPoints;
}
