import { Router } from "express";
import { z } from "zod";
import { prisma } from "@genesis/database";
import { transferMoney } from "@genesis/economy";
import { eventBus } from "@genesis/shared";

export const contractsRouter = Router();

const createSchema = z.object({
  creatorId: z.string().uuid(),
  title: z.string().min(3).max(80),
  description: z.string().min(1).max(2000),
  requirements: z.record(z.unknown()).default({}),
  reward: z.string().regex(/^\d+$/, "reward must be a positive integer string"),
  deadline: z.string().datetime().optional(),
});

contractsRouter.get("/", async (req, res, next) => {
  try {
    const status = typeof req.query.status === "string" ? req.query.status : undefined;
    const contracts = await prisma.contract.findMany({
      where: status ? { status: status as never } : { status: "OPEN" },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    return res.json(contracts.map((c) => ({ ...c, reward: c.reward.toString() })));
  } catch (err) {
    next(err);
  }
});

contractsRouter.post("/", async (req, res, next) => {
  try {
    const body = createSchema.parse(req.body);

    // Creator must have the funds available before a contract can be
    // opened — otherwise a player could spam unfundable contracts.
    const creatorWallet = await prisma.wallet.findUniqueOrThrow({
      where: { playerId: body.creatorId },
    });
    const reward = BigInt(body.reward);
    if (creatorWallet.balance < reward) {
      return res.status(400).json({ error: "insufficient_funds_to_fund_contract" });
    }

    const contract = await prisma.contract.create({
      data: {
        creatorId: body.creatorId,
        title: body.title,
        description: body.description,
        requirements: body.requirements,
        reward,
        deadline: body.deadline ? new Date(body.deadline) : undefined,
      },
    });

    eventBus.emit("CONTRACT_CREATED", {
      contractId: contract.id,
      creatorId: contract.creatorId,
      reward: contract.reward.toString(),
    });

    return res.status(201).json({ ...contract, reward: contract.reward.toString() });
  } catch (err) {
    next(err);
  }
});

const acceptSchema = z.object({ executorId: z.string().uuid() });

contractsRouter.post("/:id/accept", async (req, res, next) => {
  try {
    const { executorId } = acceptSchema.parse(req.body);

    const contract = await prisma.$transaction(async (tx) => {
      const existing = await tx.contract.findUniqueOrThrow({ where: { id: req.params.id } });
      if (existing.status !== "OPEN") {
        throw Object.assign(new Error("contract_not_open"), { status: 409 });
      }
      if (existing.creatorId === executorId) {
        throw Object.assign(new Error("cannot_accept_own_contract"), { status: 400 });
      }
      return tx.contract.update({
        where: { id: req.params.id },
        data: { status: "ACCEPTED", executorId, acceptedAt: new Date() },
      });
    });

    eventBus.emit("CONTRACT_ACCEPTED", { contractId: contract.id, executorId });
    return res.json({ ...contract, reward: contract.reward.toString() });
  } catch (err) {
    next(err);
  }
});

contractsRouter.post("/:id/complete", async (req, res, next) => {
  try {
    const contract = await prisma.$transaction(async (tx) => {
      const existing = await tx.contract.findUniqueOrThrow({ where: { id: req.params.id } });
      if (existing.status !== "ACCEPTED" || !existing.executorId) {
        throw Object.assign(new Error("contract_not_acceptable_for_completion"), { status: 409 });
      }

      const creatorWallet = await tx.wallet.findUniqueOrThrow({ where: { playerId: existing.creatorId } });
      const executorWallet = await tx.wallet.findUniqueOrThrow({ where: { playerId: existing.executorId } });

      await transferMoney(tx, {
        fromWalletId: creatorWallet.id,
        toWalletId: executorWallet.id,
        amount: existing.reward,
        reason: `contract_payout:${existing.id}`,
        reference: `contract_complete:${existing.id}`,
        actor: existing.creatorId,
        context: { contractId: existing.id },
      });

      return tx.contract.update({
        where: { id: existing.id },
        data: { status: "COMPLETED", completedAt: new Date() },
      });
    });

    eventBus.emit("CONTRACT_COMPLETED", {
      contractId: contract.id,
      executorId: contract.executorId!,
      reward: contract.reward.toString(),
    });

    return res.json({ ...contract, reward: contract.reward.toString() });
  } catch (err) {
    next(err);
  }
});
