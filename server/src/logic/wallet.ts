// Kristall-Buchhaltung: gekaufte und erspielte Kristalle werden getrennt geführt,
// jede Bewegung landet als unveränderlicher Ledger-Eintrag. Nötig für Erstattungen
// und für den geplanten EU Digital Fairness Act.

import { GameError } from "./economy.ts";

export interface Wallet {
  purchased: number;
  earned: number;
}

export type LedgerReason =
  | "purchase"
  | "refund"
  | "daily_reward"
  | "event_reward"
  | "speedup"
  | "tavern_draw"
  | "shop_offer";

export interface LedgerEntry {
  /** Positiv = Gutschrift, negativ = Abbuchung. */
  purchasedDelta: number;
  earnedDelta: number;
  reason: LedgerReason;
  /** z. B. Store-Transaktions-ID oder Angebots-ID */
  reference: string;
  atMs: number;
}

export function emptyWallet(): Wallet {
  return { purchased: 0, earned: 0 };
}

export function balance(w: Wallet): number {
  return w.purchased + w.earned;
}

export function creditPurchased(w: Wallet, amount: number, reference: string, atMs: number): [Wallet, LedgerEntry] {
  assertPositive(amount);
  return [
    { ...w, purchased: w.purchased + amount },
    { purchasedDelta: amount, earnedDelta: 0, reason: "purchase", reference, atMs },
  ];
}

export function creditEarned(
  w: Wallet,
  amount: number,
  reason: "daily_reward" | "event_reward",
  reference: string,
  atMs: number,
): [Wallet, LedgerEntry] {
  assertPositive(amount);
  return [{ ...w, earned: w.earned + amount }, { purchasedDelta: 0, earnedDelta: amount, reason, reference, atMs }];
}

/**
 * Bucht Kristalle ab. Erspielte Kristalle werden zuerst verbraucht, damit gekaufte
 * so lange wie möglich unverbraucht (und damit sauber erstattbar) bleiben.
 */
export function spend(
  w: Wallet,
  amount: number,
  reason: "speedup" | "tavern_draw" | "shop_offer",
  reference: string,
  atMs: number,
): [Wallet, LedgerEntry] {
  assertPositive(amount);
  if (balance(w) < amount) throw new GameError("not_enough_crystals", "Nicht genug Glutkristalle.");
  const fromEarned = Math.min(w.earned, amount);
  const fromPurchased = amount - fromEarned;
  return [
    { purchased: w.purchased - fromPurchased, earned: w.earned - fromEarned },
    { purchasedDelta: -fromPurchased, earnedDelta: -fromEarned, reason, reference, atMs },
  ];
}

/**
 * Erstattung durch den Store: zieht die gekauften Kristalle wieder ab. Sind sie schon
 * ausgegeben, wird der gekaufte Kontostand negativ und künftige Käufe gleichen das aus.
 */
export function refund(w: Wallet, amount: number, reference: string, atMs: number): [Wallet, LedgerEntry] {
  assertPositive(amount);
  return [
    { ...w, purchased: w.purchased - amount },
    { purchasedDelta: -amount, earnedDelta: 0, reason: "refund", reference, atMs },
  ];
}

function assertPositive(amount: number): void {
  if (!Number.isInteger(amount) || amount <= 0) throw new GameError("invalid_amount", "Betrag muss eine positive ganze Zahl sein.");
}
