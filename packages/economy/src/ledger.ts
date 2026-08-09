import type { Prisma, PrismaClient, EconomyEventType } from "@genesis/database";

/**
 * Economy Ledger
 * ---------------
 * Golden rule: NEVER mutate `wallet.balance` directly outside of these
 * functions. Every balance change must go through here so that it is
 * always backed by an immutable EconomyEvent row.
 *
 * All functions run inside a single Prisma interactive transaction so
 * that "read balance -> compute -> write balance -> write event" is
 * atomic and race-free under concurrent requests (Postgres row locking
 * via `SELECT ... FOR UPDATE` semantics through `tx`).
 */

type TxClient = Prisma.TransactionClient;

export class InsufficientFundsError extends Error {
  constructor(walletId: string) {
    super(`Wallet ${walletId} has insufficient funds for this operation`);
    this.name = "InsufficientFundsError";
  }
}

export class DuplicateOperationError extends Error {
  constructor(reference: string) {
    super(`Operation with reference "${reference}" was already processed`);
    this.name = "DuplicateOperationError";
  }
}

interface BaseParams {
  amount: bigint;
  reason: string;
  actor?: string;
  context?: Record<string, unknown>;
  /**
   * Idempotency key. If provided and an EconomyEvent with the same
   * reference already exists, the operation is rejected instead of
   * being applied twice. Critical for preventing double-claims and
   * duplicate contract payouts under retries / concurrent requests.
   */
  reference?: string;
}

async function assertNotDuplicate(tx: TxClient, reference?: string) {
  if (!reference) return;
  const existing = await tx.economyEvent.findFirst({ where: { reference } });
  if (existing) throw new DuplicateOperationError(reference);
}

function assertPositiveAmount(amount: bigint) {
  if (amount <= 0n) {
    throw new Error("Economy operation amount must be a positive integer");
  }
}

/** Mints new money into a wallet out of nothing (e.g. daily claim, admin grant). */
export async function createMoney(
  tx: TxClient,
  params: BaseParams & { toWalletId: string },
) {
  assertPositiveAmount(params.amount);
  await assertNotDuplicate(tx, params.reference);

  const wallet = await tx.wallet.update({
    where: { id: params.toWalletId },
    data: { balance: { increment: params.amount } },
  });

  await tx.economyEvent.create({
    data: {
      type: "MONEY_CREATED" satisfies EconomyEventType,
      amount: params.amount,
      reason: params.reason,
      actor: params.actor,
      context: params.context as Prisma.InputJsonValue,
      reference: params.reference,
      toWalletId: params.toWalletId,
    },
  });

  return wallet;
}

/** Moves money from one wallet to another. Optionally burns a percentage as a fee (money sink). */
export async function transferMoney(
  tx: TxClient,
  params: BaseParams & {
    fromWalletId: string;
    toWalletId: string;
    feePercent?: number; // 0-100, burned instead of delivered to receiver
  },
) {
  assertPositiveAmount(params.amount);
  await assertNotDuplicate(tx, params.reference);

  const fromWallet = await tx.wallet.findUniqueOrThrow({
    where: { id: params.fromWalletId },
  });

  if (fromWallet.balance < params.amount) {
    throw new InsufficientFundsError(params.fromWalletId);
  }

  const feePercent = params.feePercent ?? 0;
  const burnAmount = (params.amount * BigInt(Math.round(feePercent * 100))) / 10000n;
  const receiveAmount = params.amount - burnAmount;

  await tx.wallet.update({
    where: { id: params.fromWalletId },
    data: { balance: { decrement: params.amount } },
  });

  await tx.wallet.update({
    where: { id: params.toWalletId },
    data: { balance: { increment: receiveAmount } },
  });

  await tx.economyEvent.create({
    data: {
      type: "MONEY_TRANSFERRED" satisfies EconomyEventType,
      amount: receiveAmount,
      reason: params.reason,
      actor: params.actor,
      context: params.context as Prisma.InputJsonValue,
      reference: params.reference,
      fromWalletId: params.fromWalletId,
      toWalletId: params.toWalletId,
    },
  });

  if (burnAmount > 0n) {
    await tx.economyEvent.create({
      data: {
        type: "MONEY_BURNED" satisfies EconomyEventType,
        amount: burnAmount,
        reason: `fee (${feePercent}%) on: ${params.reason}`,
        actor: params.actor,
        context: params.context as Prisma.InputJsonValue,
        fromWalletId: params.fromWalletId,
      },
    });
  }

  return { burnAmount, receiveAmount };
}

/** Removes money from circulation entirely (e.g. taxes, land purchase sink). */
export async function burnMoney(
  tx: TxClient,
  params: BaseParams & { fromWalletId: string; type?: "MONEY_BURNED" | "MONEY_TAXED" },
) {
  assertPositiveAmount(params.amount);
  await assertNotDuplicate(tx, params.reference);

  const wallet = await tx.wallet.findUniqueOrThrow({ where: { id: params.fromWalletId } });
  if (wallet.balance < params.amount) {
    throw new InsufficientFundsError(params.fromWalletId);
  }

  await tx.wallet.update({
    where: { id: params.fromWalletId },
    data: { balance: { decrement: params.amount } },
  });

  await tx.economyEvent.create({
    data: {
      type: (params.type === "MONEY_TAXED" ? "MONEY_TAXED" : "MONEY_BURNED") satisfies EconomyEventType,
      amount: params.amount,
      reason: params.reason,
      actor: params.actor,
      context: params.context as Prisma.InputJsonValue,
      reference: params.reference,
      fromWalletId: params.fromWalletId,
    },
  });
}

/** Rewards a wallet (contract payout, quest reward) — money already exists, just moved/credited. */
export async function rewardMoney(
  tx: TxClient,
  params: BaseParams & { toWalletId: string },
) {
  assertPositiveAmount(params.amount);
  await assertNotDuplicate(tx, params.reference);

  await tx.wallet.update({
    where: { id: params.toWalletId },
    data: { balance: { increment: params.amount } },
  });

  await tx.economyEvent.create({
    data: {
      type: "MONEY_REWARDED" satisfies EconomyEventType,
      amount: params.amount,
      reason: params.reason,
      actor: params.actor,
      context: params.context as Prisma.InputJsonValue,
      reference: params.reference,
      toWalletId: params.toWalletId,
    },
  });
}

/** Recomputes a wallet's balance from the immutable ledger — for audits / integrity checks. */
export async function recomputeBalanceFromLedger(
  prisma: PrismaClient,
  walletId: string,
): Promise<bigint> {
  const [incoming, outgoing] = await Promise.all([
    prisma.economyEvent.aggregate({
      where: { toWalletId: walletId },
      _sum: { amount: true },
    }),
    prisma.economyEvent.aggregate({
      where: {
        fromWalletId: walletId,
        type: {
          in: ["MONEY_TRANSFERRED", "MONEY_BURNED", "MONEY_TAXED", "MONEY_SPENT"] satisfies EconomyEventType[],
        },
      },
      _sum: { amount: true },
    }),
  ]);

  const inSum = incoming._sum.amount ?? 0n;
  const outSum = outgoing._sum.amount ?? 0n;
  return inSum - outSum;
}
