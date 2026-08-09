import type { PrismaClient, EconomyEventType } from "@genesis/database";

/** Answers the questions from spec §16 — Money Supply. */
export async function getEconomySnapshot(prisma: PrismaClient) {
  const [created, burned, transferred, wallets, since24h] = await Promise.all([
    prisma.economyEvent.aggregate({
      where: { type: "MONEY_CREATED" satisfies EconomyEventType },
      _sum: { amount: true },
    }),
    prisma.economyEvent.aggregate({
      where: { type: { in: ["MONEY_BURNED" satisfies EconomyEventType, "MONEY_TAXED" satisfies EconomyEventType] } },
      _sum: { amount: true },
    }),
    prisma.economyEvent.aggregate({
      where: { type: "MONEY_TRANSFERRED" satisfies EconomyEventType },
      _sum: { amount: true },
    }),
    prisma.wallet.findMany({ select: { balance: true } }),
    prisma.economyEvent.aggregate({
      where: {
        type: "MONEY_CREATED" satisfies EconomyEventType,
        createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
      },
      _sum: { amount: true },
    }),
  ]);

  const balances = wallets.map((w) => w.balance).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const totalSupply = balances.reduce((acc, b) => acc + b, 0n);
  const playerCount = balances.length || 1;
  const averageWealth = totalSupply / BigInt(playerCount);
  const medianWealth = balances.length
    ? balances[Math.floor(balances.length / 2)]
    : 0n;

  return {
    totalMoneyCreated: created._sum.amount ?? 0n,
    totalMoneyBurned: burned._sum.amount ?? 0n,
    totalMoneyTransferred: transferred._sum.amount ?? 0n,
    moneyCreatedLast24h: since24h._sum.amount ?? 0n,
    currentSupply: totalSupply,
    averageWealth,
    medianWealth,
    playerCount: wallets.length,
  };
}
