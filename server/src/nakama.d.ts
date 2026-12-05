// Minimale Typen für die Teile der Nakama-TypeScript-Runtime, die wir nutzen.
// Vollständige Typen: https://github.com/heroiclabs/nakama-common (index.d.ts).
// Sobald der Server wächst, diese Datei durch die offiziellen Typen ersetzen.

declare namespace nkruntime {
  interface Context {
    userId: string;
  }
  interface Logger {
    info(format: string, ...params: unknown[]): void;
    warn(format: string, ...params: unknown[]): void;
    error(format: string, ...params: unknown[]): void;
  }
  interface StorageReadRequest {
    collection: string;
    key: string;
    userId: string;
  }
  interface StorageObject {
    collection: string;
    key: string;
    userId: string;
    value: { [key: string]: unknown };
    version: string;
  }
  interface StorageWriteRequest {
    collection: string;
    key: string;
    userId: string;
    value: { [key: string]: unknown };
    version?: string;
    permissionRead?: 0 | 1 | 2;
    permissionWrite?: 0 | 1;
  }
  interface WalletUpdate {
    userId: string;
    changeset: { [key: string]: number };
    metadata?: { [key: string]: unknown };
  }
  interface ValidatedPurchase {
    productId: string;
    transactionId: string;
    seenBefore: boolean;
  }
  interface ValidatePurchaseResponse {
    validatedPurchases: ValidatedPurchase[];
  }
  interface Account {
    wallet: { [key: string]: number };
  }
  interface Nakama {
    storageRead(reads: StorageReadRequest[]): StorageObject[];
    multiUpdate(
      accountUpdates: unknown[] | null,
      storageWrites: StorageWriteRequest[] | null,
      walletUpdates: WalletUpdate[] | null,
      updateLedger?: boolean,
    ): unknown;
    accountGetId(userId: string): Account;
    purchaseValidateApple(userId: string, receipt: string, persist?: boolean): ValidatePurchaseResponse;
    purchaseValidateGoogle(userId: string, receipt: string, persist?: boolean): ValidatePurchaseResponse;
  }
  type RpcFunction = (ctx: Context, logger: Logger, nk: Nakama, payload: string) => string | void;
  interface Initializer {
    registerRpc(id: string, func: RpcFunction): void;
  }
}
