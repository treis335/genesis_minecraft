import { Router } from "express";
import { z } from "zod";
import { prisma } from "@genesis/database";
import { eventBus } from "@genesis/shared";

export const playersRouter = Router();

const registerSchema = z.object({
  minecraftUid: z.string().uuid(),
  username: z.string().min(3).max(16),
});

/**
 * Registers a new player (or returns the existing one — idempotent by
 * minecraftUid). Also provisions their wallet, since in this game every
 * player must always have exactly one wallet from the moment they exist.
 */
playersRouter.post("/register", async (req, res, next) => {
  try {
    const body = registerSchema.parse(req.body);

    const existing = await prisma.player.findUnique({
      where: { minecraftUid: body.minecraftUid },
      include: { wallet: true },
    });
    if (existing) return res.status(200).json(existing);

    const player = await prisma.player.create({
      data: {
        minecraftUid: body.minecraftUid,
        username: body.username,
        wallet: { create: { balance: 0n } },
      },
      include: { wallet: true },
    });

    eventBus.emit("PLAYER_REGISTERED", {
      playerId: player.id,
      username: player.username,
      minecraftUid: player.minecraftUid,
    });

    return res.status(201).json(player);
  } catch (err) {
    next(err);
  }
});

playersRouter.get("/:id", async (req, res, next) => {
  try {
    const player = await prisma.player.findUnique({
      where: { id: req.params.id },
      include: { wallet: true },
    });
    if (!player) return res.status(404).json({ error: "player_not_found" });
    return res.json(player);
  } catch (err) {
    next(err);
  }
});

playersRouter.get("/:id/wallet", async (req, res, next) => {
  try {
    const wallet = await prisma.wallet.findUnique({ where: { playerId: req.params.id } });
    if (!wallet) return res.status(404).json({ error: "wallet_not_found" });
    return res.json({ ...wallet, balance: wallet.balance.toString() });
  } catch (err) {
    next(err);
  }
});
