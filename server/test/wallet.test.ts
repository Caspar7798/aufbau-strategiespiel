import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyWallet, creditPurchased, creditEarned, spend, refund, balance } from "../src/logic/wallet.ts";
import { GameError } from "../src/logic/economy.ts";

test("erspielte Kristalle werden zuerst ausgegeben", () => {
  let [w] = creditPurchased(emptyWallet(), 500, "tx1", 0);
  [w] = creditEarned(w, 100, "daily_reward", "tag1", 0);
  const [after, entry] = spend(w, 150, "speedup", "f5", 0);
  assert.deepEqual(after, { purchased: 450, earned: 0 });
  assert.equal(entry.earnedDelta, -100);
  assert.equal(entry.purchasedDelta, -50);
});

test("zu wenig Kristalle wird abgelehnt", () => {
  assert.throws(() => spend(emptyWallet(), 1, "speedup", "x", 0), (e: GameError) => e.code === "not_enough_crystals");
});

test("Erstattung kann den gekauften Stand negativ machen", () => {
  let [w] = creditPurchased(emptyWallet(), 100, "tx1", 0);
  [w] = spend(w, 100, "tavern_draw", "z1", 0);
  const [after] = refund(w, 100, "tx1", 0);
  assert.equal(after.purchased, -100);
  assert.equal(balance(after), -100);
});

test("nur positive ganze Beträge", () => {
  assert.throws(() => creditPurchased(emptyWallet(), 0, "x", 0), GameError);
  assert.throws(() => creditPurchased(emptyWallet(), 1.5, "x", 0), GameError);
});
