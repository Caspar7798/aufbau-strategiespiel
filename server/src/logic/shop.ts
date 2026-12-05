// Kristallpakete: Mengenbonus wie im Wirtschaftsmodell, doppelte Menge beim ersten Kauf je Paket.

export interface CrystalPack {
  productId: string;
  name: string;
  priceEur: number;
  baseCrystals: number;
  bonus: number;
}

export interface ShopConfig {
  crystalPacks: CrystalPack[];
  firstPurchaseMultiplier: number;
}

export function findPack(shop: ShopConfig, productId: string): CrystalPack | undefined {
  return shop.crystalPacks.find((p) => p.productId === productId);
}

/** Kristalle inklusive Bonus, ohne Erstkauf-Verdopplung. */
export function packCrystals(pack: CrystalPack): number {
  return pack.baseCrystals + Math.round(pack.baseCrystals * pack.bonus);
}

/** Kristalle für diesen Kauf, abhängig davon, ob das Paket schon einmal gekauft wurde. */
export function crystalsForPurchase(shop: ShopConfig, pack: CrystalPack, boughtBefore: boolean): number {
  return packCrystals(pack) * (boughtBefore ? 1 : shop.firstPurchaseMultiplier);
}

/** Text für die Shop-Anzeige, z. B. "+75 % Bonus". */
export function bonusLabel(pack: CrystalPack): string {
  return pack.bonus === 0 ? "Einstieg" : `+${Math.round(pack.bonus * 100)} % Bonus`;
}
