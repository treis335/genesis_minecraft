import express from "express";
import cors from "cors";
import helmet from "helmet";
import { playersRouter } from "./routes/players";
import { claimRouter } from "./routes/claim";
import { economyRouter } from "./routes/economy";
import { contractsRouter } from "./routes/contracts";
import { landRouter } from "./routes/land";
import { errorHandler } from "./middleware/errorHandler";

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(cors());
  app.use(express.json());

  app.get("/health", (_req, res) => res.json({ status: "ok", ts: new Date().toISOString() }));

  app.use("/api/v1/player", playersRouter);
  app.use("/api/v1/claim", claimRouter);
  app.use("/api/v1/economy", economyRouter);
  app.use("/api/v1/contracts", contractsRouter);
  app.use("/api/v1/land", landRouter);

  app.use((_req, res) => res.status(404).json({ error: "not_found" }));
  app.use(errorHandler);

  return app;
}
