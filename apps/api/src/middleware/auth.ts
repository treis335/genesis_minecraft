import type { Request, Response, NextFunction } from "express";
import { config } from "@genesis/shared";

/**
 * MVP auth: the Minecraft plugin authenticates with a shared secret
 * header. This is intentionally simple for Milestone 1 — swap for
 * proper signed requests / per-server keys before any real deployment.
 */
export function requirePluginKey(req: Request, res: Response, next: NextFunction) {
  const key = req.header("x-genesis-api-key");
  if (!key || key !== config.auth.pluginApiKey) {
    return res.status(401).json({ error: "unauthorized" });
  }
  next();
}
