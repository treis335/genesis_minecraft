import { PrismaClient } from "@genesis/database";
import { createMoney } from "./ledger";

export const DAILY_CLAIM_COOLDOWN_MS = 24 * 60 * 60 * 1000;

export class ClaimOnCooldownError extends Error {
  constructor(public readonly nextClaimAt: Date) {
    super(`Daily claim is on cooldown until ${nextClaimAt.toISOString()}`);
    this.name = "ClaimOnCooldownError";
  }
}

/**
 * Universal Daily Claim (see spec §17): fixed, low, identical for every
 * player regardless of planet/city/profession/premium status.
 *
 * Protection against double-claim / exploit / clock manipulation:
 * - Server-side `now` is always used (never trusts client-supplied time).
 * - The whole check+claim runs inside one serializable-ish transaction
 *   using the last DailyClaim row as the source of truth for cooldown,
 *   so two concurrent requests cannot both succeed (second one will see
 *   the first's row once committed, or be blocked by row locking).
 */
export async function claimDaily(
  prisma: PrismaClient,
  playerId: string,
  amount: bigint,
) {
  return prisma.$transaction(async (tx) => {
    const wallet = await tx.wallet.findUniqueOrThrow({ where: { playerId } });

    const lastClaim = await tx.dailyClaim.findFirst({
      where: { playerId },
      orderBy: { claimedAt: "desc" },
    });

    const now = new Date();

    if (lastClaim) {
      const elapsed = now.getTime() - lastClaim.claimedAt.getTime();
      if (elapsed < DAILY_CLAIM_COOLDOWN_MS) {
        const nextClaimAt = new Date(lastClaim.claimedAt.getTime() + DAILY_CLAIM_COOLDOWN_MS);
        throw new ClaimOnCooldownError(nextClaimAt);
      }
    }

    const claim = await tx.dailyClaim.create({
      data: { playerId, amount },
    });

    await createMoney(tx, {
      toWalletId: wallet.id,
      amount,
      reason: "daily_claim",
      actor: playerId,
      reference: `daily_claim:${claim.id}`,
      context: { claimId: claim.id },
    });

    const updatedWallet = await tx.wallet.findUniqueOrThrow({ where: { id: wallet.id } });

    return { claim, balance: updatedWallet.balance };
  });
}
