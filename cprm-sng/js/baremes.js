export const CATEGORIES = [
  { id: "sng", label: "SnG" },
  { id: "sngTurbo", label: "SnG turbo" },
  { id: "cash", label: "Cash" }
];

export const SCORING_VERSION = 3;

const fixed = value => ({ type: "fixed", value });
const perPlayer = value => ({ type: "perPlayer", value });

// Construit les 10 places : les places listées dans `top`, puis `others` points fixes.
function buildRanks(top, others) {
  return Array.from({ length: 10 }, (_, i) => top[i] ?? fixed(others));
}

// SnG classique : 0 pt par kill, 50 pts fixes aux places non primées.
function sngConfig(count) {
  const top = count <= 6
    ? [perPlayer(100), perPlayer(50)]
    : [perPlayer(75), perPlayer(45), perPlayer(30)];
  return { killPoints: 0, winnerSelfKill: true, ranks: buildRanks(top, 50) };
}

// SnG turbo : 25 pts par kill, 0 pt de base aux places non primées.
function turboConfig() {
  return { killPoints: 25, winnerSelfKill: true, ranks: buildRanks([perPlayer(50), perPlayer(25)], 0) };
}

export function defaultScoringFor(category, count) {
  const n = Number(count);
  if (category === "sng" && n >= 5 && n <= 10) return sngConfig(n);
  if (category === "sngTurbo" && n >= 5 && n <= 6) return turboConfig();
  return null;
}

export function defaultScoring() {
  const sng = {}, sngTurbo = {};
  for (let n = 5; n <= 10; n++) sng[n] = sngConfig(n);
  for (let n = 5; n <= 6; n++) sngTurbo[n] = turboConfig();
  return { sng: { byPlayerCount: sng }, sngTurbo: { byPlayerCount: sngTurbo }, cash: {} };
}

export const DEFAULT_SCORING = defaultScoring();
