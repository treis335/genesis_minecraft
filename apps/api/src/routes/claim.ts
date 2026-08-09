import { Router } from "express";
import { z } from "zod";
import { prisma } from "@genesis/database";
import { claimDaily } from "@genesis/economy";
import { config, eventBus } from "@genesis/shared";

export const claimRouter = Router();

const claimSchema = z.object({
  playerId: z.string().uuid(),
});

/**
 * Universal Daily Claim (spec §17-18). Fixed amount, identical for every
 * player. All anti-exploit logic (cooldown, idempotency, no negative
 * balances) lives in @genesis/economy — this route is a thin transport
 * layer only.
 */
claimRouter.post("/", async (req, res, next) => {
  try {
    const { playerId } = claimSchema.parse(req.body);

    try {
      const result = await claimDaily(prisma, playerId, config.economy.dailyClaimAmount);
      eventBus.emit("DAILY_CLAIM_SUCCEEDED", {
        playerId,
        amount: config.economy.dailyClaimAmount.toString(),
      });
      return res.status(200).json({
        claimId: result.claim.id,
        amount: result.claim.amount.toString(),
        balance: result.balance.toString(),
        claimedAt: result.claim.claimedAt,
      });
    } catch (err) {
      eventBus.emit("DAILY_CLAIM_REJECTED", {
        playerId,
        reason: err instanceof Error ? err.message : "unknown",
      });
      throw err;
    }
  } catch (err) {
    next(err);
  }
});
