// Nakama-Einstiegspunkt: registriert die RPCs, die der Unity-Client aufruft.
// Der Client schickt nur Absichten; alle Werte berechnet der Server.

import economyJson from "../../config/economy.json";
import shopJson from "../../config/shop.json";
import {
  type EconomyConfig,
  type PlayerState,
  GameError,
  collect,
  completeIfDue,
  crystalsToEuro,
  displayResources,
  fortressBuildMs,
  fortressCost,
  newPlayer,
  speedupCost,
  startFortressUpgrade,
} from "./logic/economy.ts";
import { type Wallet, type LedgerEntry, spend, creditPurchased } from "./logic/wallet.ts";
import { type ShopConfig, findPack, crystalsForPurchase, packCrystals, bonusLabel } from "./logic/shop.ts";

const cfg = economyJson as unknown as EconomyConfig;
const shop = shopJson as unknown as ShopConfig;

const STATE = { collection: "player", key: "state" };
const PURCHASED = "crystals_purchased";
const EARNED = "crystals_earned";

interface StoredState {
  player: PlayerState;
  boughtProducts: string[];
}

function load(nk: nkruntime.Nakama, userId: string): { data: StoredState; version?: string } {
  const objs = nk.storageRead([{ ...STATE, userId }]);
  if (objs.length === 0) return { data: { player: newPlayer(cfg, Date.now()), boughtProducts: [] } };
  return { data: objs[0].value as unknown as StoredState, version: objs[0].version };
}

function walletOf(nk: nkruntime.Nakama, userId: string): Wallet {
  const w = nk.accountGetId(userId).wallet || {};
  return { purchased: w[PURCHASED] || 0, earned: w[EARNED] || 0 };
}

/** Schreibt Spielstand und Kristallbewegung in einer Transaktion. `version` verhindert parallele Überschreibungen. */
function save(nk: nkruntime.Nakama, userId: string, data: StoredState, version: string | undefined, entry?: LedgerEntry): void {
  const writes: nkruntime.StorageWriteRequest[] = [
    { ...STATE, userId, value: data as unknown as { [key: string]: unknown }, version: version ?? "*", permissionRead: 1, permissionWrite: 0 },
  ];
  const wallet = entry
    ? [{ userId, changeset: { [PURCHASED]: entry.purchasedDelta, [EARNED]: entry.earnedDelta }, metadata: { reason: entry.reason, reference: entry.reference } }]
    : null;
  nk.multiUpdate(null, writes, wallet, true);
}

function view(nk: nkruntime.Nakama, userId: string, data: StoredState, nowMs: number): string {
  const p = data.player;
  const next = p.fortressLevel < cfg.fortress.maxLevel ? p.fortressLevel + 1 : null;
  const w = walletOf(nk, userId);
  const speedup = speedupCost(cfg, p, nowMs);
  return JSON.stringify({
    fortressLevel: p.fortressLevel,
    resources: displayResources(p.resources),
    upgrade: p.upgrade,
    nextLevel: next ? { level: next, cost: fortressCost(cfg, next), buildMs: fortressBuildMs(cfg, next) } : null,
    crystals: w.purchased + w.earned,
    speedup: p.upgrade ? { crystals: speedup, euroValue: crystalsToEuro(cfg, speedup) } : null,
  });
}

function wrap(fn: (ctx: nkruntime.Context, nk: nkruntime.Nakama, payload: string) => string): nkruntime.RpcFunction {
  return (ctx, logger, nk, payload) => {
    try {
      return fn(ctx, nk, payload);
    } catch (e) {
      if (e instanceof GameError) throw { message: e.message, code: 9 /* FAILED_PRECONDITION */, gameCode: e.code };
      logger.error("RPC-Fehler: %v", e);
      throw e;
    }
  };
}

const rpcGetState = wrap((ctx, nk) => {
  const now = Date.now();
  const { data, version } = load(nk, ctx.userId);
  data.player = completeIfDue(cfg, collect(cfg, data.player, now), now);
  save(nk, ctx.userId, data, version);
  return view(nk, ctx.userId, data, now);
});

const rpcUpgradeFortress = wrap((ctx, nk) => {
  const now = Date.now();
  const { data, version } = load(nk, ctx.userId);
  data.player = startFortressUpgrade(cfg, data.player, now);
  save(nk, ctx.userId, data, version);
  return view(nk, ctx.userId, data, now);
});

const rpcSpeedup = wrap((ctx, nk) => {
  const now = Date.now();
  const { data, version } = load(nk, ctx.userId);
  const p = completeIfDue(cfg, collect(cfg, data.player, now), now);
  if (!p.upgrade) throw new GameError("nothing_to_speed_up", "Es läuft kein Ausbau.");
  const cost = speedupCost(cfg, p, now);
  const [, entry] = spend(walletOf(nk, ctx.userId), cost, "speedup", `fortress_${p.upgrade.targetLevel}`, now);
  data.player = completeIfDue(cfg, { ...p, upgrade: { ...p.upgrade, finishMs: now } }, now);
  save(nk, ctx.userId, data, version, entry);
  return view(nk, ctx.userId, data, now);
});

const rpcShop = wrap((ctx, nk) => {
  const { data } = load(nk, ctx.userId);
  return JSON.stringify(
    shop.crystalPacks.map((p) => ({
      productId: p.productId,
      name: p.name,
      crystals: packCrystals(p),
      label: bonusLabel(p),
      firstPurchaseDouble: !data.boughtProducts.includes(p.productId),
    })),
  );
});

/** Payload: { store: "apple" | "google", receipt: string } */
const rpcPurchase = wrap((ctx, nk, payload) => {
  const now = Date.now();
  const req = JSON.parse(payload || "{}") as { store?: string; receipt?: string };
  if (!req.receipt || (req.store !== "apple" && req.store !== "google")) throw new GameError("bad_request", "Beleg fehlt.");
  const res =
    req.store === "apple"
      ? nk.purchaseValidateApple(ctx.userId, req.receipt, true)
      : nk.purchaseValidateGoogle(ctx.userId, req.receipt, true);
  const { data, version } = load(nk, ctx.userId);
  let credited = 0;
  const references: string[] = [];
  for (const vp of res.validatedPurchases) {
    if (vp.seenBefore) continue; // schon gutgeschrieben: keine doppelte Gutschrift
    const pack = findPack(shop, vp.productId);
    if (!pack) continue;
    credited += crystalsForPurchase(shop, pack, data.boughtProducts.includes(pack.productId));
    references.push(vp.transactionId);
    if (!data.boughtProducts.includes(pack.productId)) data.boughtProducts.push(pack.productId);
  }
  if (credited > 0) {
    const [, entry] = creditPurchased(walletOf(nk, ctx.userId), credited, references.join(","), now);
    save(nk, ctx.userId, data, version, entry);
  }
  return JSON.stringify({ credited, ...JSON.parse(view(nk, ctx.userId, data, now)) });
});

function InitModule(_ctx: nkruntime.Context, logger: nkruntime.Logger, _nk: nkruntime.Nakama, initializer: nkruntime.Initializer) {
  initializer.registerRpc("get_state", rpcGetState);
  initializer.registerRpc("upgrade_fortress", rpcUpgradeFortress);
  initializer.registerRpc("speedup_upgrade", rpcSpeedup);
  initializer.registerRpc("shop_list", rpcShop);
  initializer.registerRpc("purchase_validate", rpcPurchase);
  logger.info("Glutkrone-Module geladen.");
}

// Nakama sucht InitModule als globale Funktion; diese Zeile verhindert, dass der Bundler sie entfernt.
// eslint-disable-next-line @typescript-eslint/no-unused-expressions
!InitModule && InitModule.bind(null);
