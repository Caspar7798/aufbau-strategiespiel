// Reine Spiellogik ohne Nakama-Abhängigkeit, damit sie einzeln testbar ist.
// Alle Formeln entsprechen dem Wirtschaftsmodell (Blätter Festung und Gratis-Einnahmen).

export type ResourceKind = "grain" | "wood" | "ore" | "ember";
export type Resources = Record<ResourceKind, number>;

export interface EconomyConfig {
  crystalsPerEuro: number;
  speedupCrystalsPerHour: number;
  fortress: {
    maxLevel: number;
    buildMinutesLevel2: number;
    timeGrowth: number;
    costGrowth: number;
    woodLevel2: number;
    grainShareOfWood: number;
    oreShareOfWood: number;
    oreFromLevel: number;
    emberBase: number;
    emberGrowth: number;
    emberFromLevel: number;
  };
  income: {
    resourcesPerDayLevel2: number;
    growthPerLevel: number;
    productionShare: number;
    split: { grain: number; wood: number; ore: number };
  };
  startResources: Resources;
  freeCrystalsPerDay: number;
}

export interface PlayerState {
  fortressLevel: number;
  resources: Resources;
  /** Zeitpunkt (ms) der letzten Hochrechnung der Produktion. */
  lastCalcMs: number;
  /** Laufender Ausbau der Festung auf `targetLevel`, fertig bei `finishMs`. */
  upgrade: { targetLevel: number; finishMs: number } | null;
}

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

/** Wie im Sheet: ROUND(x, -1) */
function round10(x: number): number {
  return Math.round(x / 10) * 10;
}

export function newPlayer(cfg: EconomyConfig, nowMs: number): PlayerState {
  return { fortressLevel: 1, resources: { ...cfg.startResources }, lastCalcMs: nowMs, upgrade: null };
}

/** Kosten, um die Festung auf `level` (2 bis maxLevel) auszubauen. */
export function fortressCost(cfg: EconomyConfig, level: number): Resources {
  const f = cfg.fortress;
  assertLevel(cfg, level);
  const wood = round10(f.woodLevel2 * Math.pow(f.costGrowth, level - 2));
  return {
    wood,
    grain: round10(wood * f.grainShareOfWood),
    ore: level >= f.oreFromLevel ? round10(wood * f.oreShareOfWood) : 0,
    ember: level >= f.emberFromLevel ? Math.round(f.emberBase * Math.pow(f.emberGrowth, level - f.emberFromLevel)) : 0,
  };
}

/** Bauzeit in Millisekunden für den Ausbau auf `level`. */
export function fortressBuildMs(cfg: EconomyConfig, level: number): number {
  assertLevel(cfg, level);
  const minutes = cfg.fortress.buildMinutesLevel2 * Math.pow(cfg.fortress.timeGrowth, level - 2);
  return Math.round(minutes * 60_000);
}

/** Eigene Produktion pro Tag (nur der Produktionsanteil der Gratis-Einnahmen). */
export function productionPerDay(cfg: EconomyConfig, fortressLevel: number): Resources {
  const inc = cfg.income;
  const level = Math.max(2, fortressLevel);
  const total = inc.resourcesPerDayLevel2 * Math.pow(inc.growthPerLevel, level - 2) * inc.productionShare;
  return {
    grain: total * inc.split.grain,
    wood: total * inc.split.wood,
    ore: fortressLevel >= cfg.fortress.oreFromLevel ? total * inc.split.ore : 0,
    ember: 0,
  };
}

/**
 * Rechnet die Produktion seit `lastCalcMs` hoch. Verändert den Zustand nicht.
 * Bruchteile bleiben erhalten, damit häufiges Abrufen keine Ressourcen verliert;
 * gerundet wird nur für die Anzeige (siehe `displayResources`).
 */
export function collect(cfg: EconomyConfig, state: PlayerState, nowMs: number): PlayerState {
  const elapsed = Math.max(0, nowMs - state.lastCalcMs);
  const perDay = productionPerDay(cfg, state.fortressLevel);
  const add = (k: ResourceKind) => state.resources[k] + (perDay[k] * elapsed) / DAY_MS;
  return {
    ...state,
    resources: { grain: add("grain"), wood: add("wood"), ore: add("ore"), ember: state.resources.ember },
    lastCalcMs: nowMs,
  };
}

/** Ganze Zahlen für die Anzeige im Client. */
export function displayResources(r: Resources): Resources {
  const f = (x: number) => Math.floor(x + 1e-9);
  return { grain: f(r.grain), wood: f(r.wood), ore: f(r.ore), ember: f(r.ember) };
}

export class GameError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

/** Startet den Ausbau auf die nächste Stufe und zieht die Kosten ab. */
export function startFortressUpgrade(cfg: EconomyConfig, state: PlayerState, nowMs: number): PlayerState {
  const s = completeIfDue(cfg, collect(cfg, state, nowMs), nowMs);
  if (s.upgrade) throw new GameError("busy", "Die Festung wird bereits ausgebaut.");
  const target = s.fortressLevel + 1;
  if (target > cfg.fortress.maxLevel) throw new GameError("max_level", "Die Festung hat die höchste Stufe erreicht.");
  const cost = fortressCost(cfg, target);
  for (const k of Object.keys(cost) as ResourceKind[]) {
    if (s.resources[k] + 1e-9 < cost[k]) throw new GameError("not_enough_resources", `Es fehlen Ressourcen: ${k}.`);
  }
  const resources = { ...s.resources };
  for (const k of Object.keys(cost) as ResourceKind[]) resources[k] -= cost[k];
  return { ...s, resources, upgrade: { targetLevel: target, finishMs: nowMs + fortressBuildMs(cfg, target) } };
}

/** Schließt einen fälligen Ausbau ab. Produktion bis zum Fertigstellungszeitpunkt läuft noch mit der alten Stufe. */
export function completeIfDue(cfg: EconomyConfig, state: PlayerState, nowMs: number): PlayerState {
  if (!state.upgrade || state.upgrade.finishMs > nowMs) return state;
  const atFinish = collect(cfg, { ...state, lastCalcMs: Math.min(state.lastCalcMs, state.upgrade.finishMs) }, state.upgrade.finishMs);
  const upgraded = { ...atFinish, fortressLevel: state.upgrade.targetLevel, upgrade: null };
  return collect(cfg, upgraded, nowMs);
}

/** Kristallpreis, um die restliche Bauzeit sofort abzuschließen (angefangene Minuten zählen anteilig). */
export function speedupCost(cfg: EconomyConfig, state: PlayerState, nowMs: number): number {
  if (!state.upgrade) return 0;
  const remainingMs = Math.max(0, state.upgrade.finishMs - nowMs);
  return Math.ceil((remainingMs / HOUR_MS) * cfg.speedupCrystalsPerHour);
}

/** Euro-Gegenwert einer Kristallmenge zum Basiskurs, für die Pflichtanzeige im Shop. */
export function crystalsToEuro(cfg: EconomyConfig, crystals: number): number {
  return Math.round((crystals / cfg.crystalsPerEuro) * 100) / 100;
}

function assertLevel(cfg: EconomyConfig, level: number): void {
  if (!Number.isInteger(level) || level < 2 || level > cfg.fortress.maxLevel) {
    throw new GameError("invalid_level", `Ungültige Stufe ${level}.`);
  }
}
