import { Router } from "express";
import { prisma } from "@genesis/database";
import { getEconomySnapshot } from "@genesis/economy";

export const economyRouter = Router();

/** Spec §16/§20/§47 — money supply & economic health metrics. */
economyRouter.get("/", async (_req, res, next) => {
  try {
    const snapshot = await getEconomySnapshot(prisma);
    return res.json({
      totalMoneyCreated: snapshot.totalMoneyCreated.toString(),
      totalMoneyBurned: snapshot.totalMoneyBurned.toString(),
      totalMoneyTransferred: snapshot.totalMoneyTransferred.toString(),
      moneyCreatedLast24h: snapshot.moneyCreatedLast24h.toString(),
      currentSupply: snapshot.currentSupply.toString(),
      averageWealth: snapshot.averageWealth.toString(),
      medianWealth: snapshot.medianWealth.toString(),
      playerCount: snapshot.playerCount,
    });
  } catch (err) {
    next(err);
  }
});
