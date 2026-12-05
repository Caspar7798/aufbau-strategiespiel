import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { type ShopConfig, findPack, packCrystals, crystalsForPurchase, bonusLabel } from "../src/logic/shop.ts";

const shop = JSON.parse(readFileSync(new URL("../../config/shop.json", import.meta.url), "utf8")) as ShopConfig;

test("Paketgrößen entsprechen dem Wirtschaftsmodell", () => {
  assert.deepEqual(shop.crystalPacks.map(packCrystals), [100, 550, 1200, 2600, 7500, 17500]);
});

test("größere Pakete bringen mehr Kristalle pro Euro", () => {
  const perEuro = shop.crystalPacks.map((p) => packCrystals(p) / p.priceEur);
  for (let i = 1; i < perEuro.length; i++) assert.ok(perEuro[i] > perEuro[i - 1]);
});

test("Erstkauf verdoppelt, danach normale Menge", () => {
  const pack = findPack(shop, "drachenhort")!;
  assert.equal(crystalsForPurchase(shop, pack, false), 35000);
  assert.equal(crystalsForPurchase(shop, pack, true), 17500);
  assert.equal(bonusLabel(pack), "+75 % Bonus");
});
