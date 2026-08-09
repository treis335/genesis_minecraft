import { Router } from "express";
import { z } from "zod";
import { prisma } from "@genesis/database";
import { transferMoney, burnMoney } from "@genesis/economy";
import { config, eventBus } from "@genesis/shared";
import { requirePluginKey } from "../middleware/auth";

export const landRouter = Router();

function serializeLand(land: { price: bigint; [k: string]: unknown }) {
  return { ...land, price: land.price.toString() };
}

/** Browse land — for sale by default, optionally filtered by planet. */
landRouter.get("/", async (req, res, next) => {
  try {
    const planet = typeof req.query.planet === "string" ? req.query.planet : undefined;
    const onlyForSale = req.query.forSale !== "false"; // default true

    const lands = await prisma.land.findMany({
      where: {
        ...(planet ? { planet } : {}),
        ...(onlyForSale ? { forSale: true } : {}),
      },
      take: 200,
      orderBy: { createdAt: "desc" },
    });

    return res.json(lands.map(serializeLand));
  } catch (err) {
    next(err);
  }
});

landRouter.get("/:id", async (req, res, next) => {
  try {
    const land = await prisma.land.findUnique({ where: { id: req.params.id } });
    if (!land) return res.status(404).json({ error: "land_not_found" });
    return res.json(serializeLand(land));
  } catch (err) {
    next(err);
  }
});

const createSchema = z.object({
  planet: z.string().default("genesis-prime"),
  region: z.string().optional(),
  x: z.number().int(),
  y: z.number().int(),
  z: z.number().int(),
  price: z.string().regex(/^\d+$/, "price must be a positive integer string"),
});

/**
 * System/admin creates a new claimable plot (no owner yet). Gated behind
 * the shared plugin key for now — until Milestone 9 (Admin) exists, this
 * is how the world's initial land inventory gets seeded (e.g. by a setup
 * script or the Minecraft plugin's admin commands).
 */
landRouter.post("/", requirePluginKey, async (req, res, next) => {
  try {
    const body = createSchema.parse(req.body);
    const land = await prisma.land.create({
      data: {
        planet: body.planet,
        region: body.region,
        x: body.x,
        y: body.y,
        z: body.z,
        price: BigInt(body.price),
        forSale: true,
      },
    });
    return res.status(201).json(serializeLand(land));
  } catch (err) {
    next(err);
  }
});

const purchaseSchema = z.object({ playerId: z.string().uuid() });

/**
 * Buys a plot of land (spec §27).
 *
 * Two cases, both validated and executed atomically:
 *  - Primary sale (land has no owner yet): price is burned — this is one
 *    of the game's money sinks (spec §19), since the land isn't coming
 *    from another player's pocket.
 *  - Resale (land already has an owner and is listed forSale): price is
 *    transferred from buyer to the current owner, with the standard
 *    marketplace fee burned (spec §19/§25 money sink consistency).
 */
landRouter.post("/:id/purchase", async (req, res, next) => {
  try {
    const { playerId } = purchaseSchema.parse(req.body);

    const land = await prisma.$transaction(async (tx) => {
      const existing = await tx.land.findUniqueOrThrow({ where: { id: req.params.id } });

      if (!existing.forSale) {
        throw Object.assign(new Error("land_not_for_sale"), { status: 409 });
      }
      if (existing.ownerId === playerId) {
        throw Object.assign(new Error("already_owner"), { status: 400 });
      }

      const buyerWallet = await tx.wallet.findUniqueOrThrow({ where: { playerId } });
      if (buyerWallet.balance < existing.price) {
        throw Object.assign(new Error("insufficient_funds"), { status: 400 });
      }

      if (existing.ownerId) {
        const sellerWallet = await tx.wallet.findUniqueOrThrow({ where: { playerId: existing.ownerId } });
        await transferMoney(tx, {
          fromWalletId: buyerWallet.id,
          toWalletId: sellerWallet.id,
          amount: existing.price,
          feePercent: config.economy.marketplaceFeePercent,
          reason: `land_resale:${existing.id}`,
          reference: `land_purchase:${existing.id}:${playerId}:${Date.now()}`,
          actor: playerId,
          context: { landId: existing.id },
        });
      } else if (existing.price > 0n) {
        await burnMoney(tx, {
          fromWalletId: buyerWallet.id,
          amount: existing.price,
          reason: `land_primary_sale:${existing.id}`,
          reference: `land_purchase:${existing.id}:${playerId}:${Date.now()}`,
          actor: playerId,
          context: { landId: existing.id },
        });
      }

      return tx.land.update({
        where: { id: existing.id },
        data: {
          ownerId: playerId,
          companyId: null,
          forSale: false,
          permissions: { [playerId]: ["build", "break", "interact", "container", "invite", "manage"] },
        },
      });
    });

    eventBus.emit("LAND_PURCHASED", { landId: land.id, ownerId: playerId, price: land.price.toString() });
    return res.json(serializeLand(land));
  } catch (err) {
    next(err);
  }
});

const listForSaleSchema = z.object({ playerId: z.string().uuid(), price: z.string().regex(/^\d+$/) });

/** Owner re-lists their land for sale to another player. */
landRouter.post("/:id/list-for-sale", async (req, res, next) => {
  try {
    const body = listForSaleSchema.parse(req.body);
    const existing = await prisma.land.findUniqueOrThrow({ where: { id: req.params.id } });

    if (existing.ownerId !== body.playerId) {
      return res.status(403).json({ error: "not_the_owner" });
    }

    const land = await prisma.land.update({
      where: { id: existing.id },
      data: { forSale: true, price: BigInt(body.price) },
    });

    return res.json(serializeLand(land));
  } catch (err) {
    next(err);
  }
});
