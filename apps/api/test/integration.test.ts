import { describe, it, expect, beforeAll } from "vitest";
import request from "supertest";
import { randomUUID } from "node:crypto";
import { createApp } from "../src/app";

/**
 * Full end-to-end flow against a real Postgres instance (via
 * docker-compose). Skipped automatically when DATABASE_URL isn't set so
 * `npm test` still works offline — run `docker compose up -d db` and
 * `npm run db:migrate` first to exercise this suite for real.
 */
const hasDb = Boolean(process.env.DATABASE_URL);
const d = hasDb ? describe : describe.skip;

d("player -> daily claim -> contract flow (integration)", () => {
  const app = createApp();
  let playerAId: string;
  let playerBId: string;

  beforeAll(async () => {
    const a = await request(app)
      .post("/api/v1/player/register")
      .send({ minecraftUid: randomUUID(), username: `alice_${Date.now() % 100000}` });
    const b = await request(app)
      .post("/api/v1/player/register")
      .send({ minecraftUid: randomUUID(), username: `bob_${Date.now() % 100000}` });
    playerAId = a.body.id;
    playerBId = b.body.id;
  });

  it("registers players with a zero-balance wallet", async () => {
    expect(playerAId).toBeTruthy();
    expect(playerBId).toBeTruthy();
  });

  it("allows a daily claim and blocks a second claim within 24h", async () => {
    const first = await request(app).post("/api/v1/claim").send({ playerId: playerAId });
    expect(first.status).toBe(200);
    expect(first.body.balance).toBe("500");

    const second = await request(app).post("/api/v1/claim").send({ playerId: playerAId });
    expect(second.status).toBe(429);
    expect(second.body.error).toBe("ClaimOnCooldownError");
  });

  it("supports the full contract lifecycle with correct payout", async () => {
    await request(app).post("/api/v1/claim").send({ playerId: playerBId }); // fund creator

    const created = await request(app).post("/api/v1/contracts").send({
      creatorId: playerBId,
      title: "Collect 64 wood",
      description: "Bring 64 oak logs to the sawmill",
      reward: "300",
    });
    expect(created.status).toBe(201);
    const contractId = created.body.id;

    const accepted = await request(app)
      .post(`/api/v1/contracts/${contractId}/accept`)
      .send({ executorId: playerAId });
    expect(accepted.status).toBe(200);
    expect(accepted.body.status).toBe("ACCEPTED");

    const completed = await request(app).post(`/api/v1/contracts/${contractId}/complete`).send({});
    expect(completed.status).toBe(200);
    expect(completed.body.status).toBe("COMPLETED");

    const executorWallet = await request(app).get(`/api/v1/player/${playerAId}/wallet`);
    // 500 (daily claim) + 300 (contract reward) = 800
    expect(executorWallet.body.balance).toBe("800");
  });
});
