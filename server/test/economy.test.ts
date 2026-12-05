import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  type EconomyConfig,
  collect,
  displayResources,
  completeIfDue,
  crystalsToEuro,
  fortressBuildMs,
  fortressCost,
  newPlayer,
  speedupCost,
  startFortressUpgrade,
  GameError,
} from "../src/logic/economy.ts";

const cfg = JSON.parse(readFileSync(new URL("../../config/economy.json", import.meta.url), "utf8")) as EconomyConfig;
const HOUR = 3_600_000;

test("Festungskosten entsprechen dem Wirtschaftsmodell", () => {
  assert.deepEqual(fortressCost(cfg, 2), { wood: 200, grain: 160, ore: 0, ember: 0 });
  // Sheet Festung, Stufe 30: Holz 1.650.610, Korn 1.320.490, Erz 825.310, Glutstein 512
  assert.deepEqual(fortressCost(cfg, 30), { wood: 1650610, grain: 1320490, ore: 825310, ember: 512 });
});

test("Bauzeit Stufe 30 liegt bei rund 12,8 Tagen", () => {
  const days = fortressBuildMs(cfg, 30) / (24 * HOUR);
  assert.ok(Math.abs(days - 12.76) < 0.05, `war ${days}`);
});

test("ungültige Stufen werden abgelehnt", () => {
  assert.throws(() => fortressCost(cfg, 1), GameError);
  assert.throws(() => fortressCost(cfg, 31), GameError);
});

test("Produktion wird über die Zeit hochgerechnet", () => {
  const p = newPlayer(cfg, 0);
  const later = { ...collect(cfg, p, 24 * HOUR) };
  later.resources = displayResources(later.resources);
  // Stufe 1 rechnet wie Stufe 2: 4500 * 0,6 = 2700 pro Tag, davon 40 % Korn
  assert.equal(later.resources.grain, 1000 + 1080);
  assert.equal(later.resources.wood, 1000 + 945);
  assert.equal(later.resources.ore, 0);
});

test("häufiges Abrufen verliert keine Ressourcen", () => {
  let p = newPlayer(cfg, 0);
  for (let t = 1; t <= 1440; t++) p = collect(cfg, p, t * 60_000); // jede Minute einen Tag lang
  assert.equal(displayResources(p.resources).grain, 2080);
});

test("Ausbau zieht Kosten ab und wird nach Ablauf abgeschlossen", () => {
  const p = newPlayer(cfg, 0);
  const started = startFortressUpgrade(cfg, p, 0);
  assert.equal(started.resources.wood, 800);
  assert.equal(started.upgrade?.targetLevel, 2);
  assert.throws(() => startFortressUpgrade(cfg, started, 1000), (e: GameError) => e.code === "busy");
  const done = completeIfDue(cfg, started, 60_000);
  assert.equal(done.fortressLevel, 2);
  assert.equal(done.upgrade, null);
});

test("ohne genug Ressourcen kein Ausbau", () => {
  const p = { ...newPlayer(cfg, 0), resources: { grain: 0, wood: 0, ore: 0, ember: 0 } };
  assert.throws(() => startFortressUpgrade(cfg, p, 0), (e: GameError) => e.code === "not_enough_resources");
});

test("Sofortbau kostet 30 Kristalle pro Stunde, mit Euro-Gegenwert", () => {
  const p = { ...newPlayer(cfg, 0), upgrade: { targetLevel: 10, finishMs: 10 * HOUR } };
  assert.equal(speedupCost(cfg, p, 0), 300);
  assert.equal(speedupCost(cfg, p, 9.5 * HOUR), 15);
  assert.equal(crystalsToEuro(cfg, 300), 3);
});
