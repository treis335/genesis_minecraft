import { describe, it, expect, beforeEach } from "vitest";
import {
  createMoney,
  transferMoney,
  burnMoney,
  InsufficientFundsError,
  DuplicateOperationError,
} from "../src/ledger";

/**
 * Lightweight in-memory fake of the slice of Prisma's TransactionClient
 * that ledger.ts uses. This lets us test the economic invariants (no
 * negative balances, no double-processing, correct burn math) without
 * needing a real Postgres instance in CI-less/offline environments.
 */
function createFakeTx() {
  const wallets = new Map<string, { id: string; balance: bigint }>();
  const events: any[] = [];

  return {
    wallets,
    events,
    wallet: {
      async findUniqueOrThrow({ where: { id } }: any) {
        const w = wallets.get(id);
        if (!w) throw new Error("not found");
        return { ...w };
      },
      async update({ where: { id }, data }: any) {
        const w = wallets.get(id)!;
        if (data.balance?.increment !== undefined) w.balance += data.balance.increment;
        if (data.balance?.decrement !== undefined) w.balance -= data.balance.decrement;
        return { ...w };
      },
    },
    economyEvent: {
      async findFirst({ where: { reference } }: any) {
        return events.find((e) => e.reference === reference) ?? null;
      },
      async create({ data }: any) {
        events.push(data);
        return data;
      },
    },
  } as any;
}

describe("economy ledger", () => {
  let tx: ReturnType<typeof createFakeTx>;

  beforeEach(() => {
    tx = createFakeTx();
    tx.wallets.set("w1", { id: "w1", balance: 0n });
    tx.wallets.set("w2", { id: "w2", balance: 0n });
  });

  it("createMoney increases balance and records a MONEY_CREATED event", async () => {
    await createMoney(tx, { toWalletId: "w1", amount: 500n, reason: "daily_claim" });
    expect(tx.wallets.get("w1")!.balance).toBe(500n);
    expect(tx.events).toHaveLength(1);
    expect(tx.events[0].type).toBe("MONEY_CREATED");
  });

  it("createMoney rejects duplicate reference (idempotency / anti double-claim)", async () => {
    await createMoney(tx, { toWalletId: "w1", amount: 500n, reason: "x", reference: "ref-1" });
    await expect(
      createMoney(tx, { toWalletId: "w1", amount: 500n, reason: "x", reference: "ref-1" }),
    ).rejects.toThrow(DuplicateOperationError);
    expect(tx.wallets.get("w1")!.balance).toBe(500n); // not double-applied
  });

  it("transferMoney moves funds and applies fee burn correctly", async () => {
    tx.wallets.set("w1", { id: "w1", balance: 10_000n });

    const result = await transferMoney(tx, {
      fromWalletId: "w1",
      toWalletId: "w2",
      amount: 10_000n,
      reason: "marketplace_sale",
      feePercent: 5,
    });

    expect(result.burnAmount).toBe(500n);
    expect(result.receiveAmount).toBe(9_500n);
    expect(tx.wallets.get("w1")!.balance).toBe(0n);
    expect(tx.wallets.get("w2")!.balance).toBe(9_500n);

    const types = tx.events.map((e: any) => e.type);
    expect(types).toContain("MONEY_TRANSFERRED");
    expect(types).toContain("MONEY_BURNED");
  });

  it("transferMoney rejects when balance is insufficient", async () => {
    tx.wallets.set("w1", { id: "w1", balance: 100n });
    await expect(
      transferMoney(tx, { fromWalletId: "w1", toWalletId: "w2", amount: 500n, reason: "x" }),
    ).rejects.toThrow(InsufficientFundsError);
  });

  it("burnMoney removes funds from circulation without crediting anyone", async () => {
    tx.wallets.set("w1", { id: "w1", balance: 1_000n });
    await burnMoney(tx, { fromWalletId: "w1", amount: 200n, reason: "land_tax", type: "MONEY_TAXED" });
    expect(tx.wallets.get("w1")!.balance).toBe(800n);
    expect(tx.wallets.get("w2")!.balance).toBe(0n);
    expect(tx.events[0].type).toBe("MONEY_TAXED");
  });

  it("rejects non-positive amounts", async () => {
    await expect(
      createMoney(tx, { toWalletId: "w1", amount: 0n, reason: "x" }),
    ).rejects.toThrow();
    await expect(
      createMoney(tx, { toWalletId: "w1", amount: -10n, reason: "x" }),
    ).rejects.toThrow();
  });
});
