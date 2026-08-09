/**
 * Cross-app DTOs shared between apps/api, apps/web, apps/admin, and the
 * Minecraft plugin's expectations of API responses. Kept separate from
 * @genesis/database so the web/admin apps never need Prisma types
 * (and their bigint fields) directly — API responses always serialize
 * BigInt as string, reflected here.
 */

export interface PlayerDTO {
  id: string;
  minecraftUid: string;
  username: string;
  isPremium: boolean;
  reputation: number;
  createdAt: string;
}

export interface WalletDTO {
  id: string;
  playerId: string;
  balance: string; // BigInt serialized as string
}

export interface ContractDTO {
  id: string;
  creatorId: string;
  executorId: string | null;
  title: string;
  description: string;
  reward: string;
  status: "OPEN" | "ACCEPTED" | "COMPLETED" | "CANCELLED" | "EXPIRED";
  createdAt: string;
}

export interface EconomySnapshotDTO {
  totalMoneyCreated: string;
  totalMoneyBurned: string;
  totalMoneyTransferred: string;
  moneyCreatedLast24h: string;
  currentSupply: string;
  averageWealth: string;
  medianWealth: string;
  playerCount: number;
}
