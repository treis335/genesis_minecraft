import type { NextFunction, Request, Response } from "express";
import { InsufficientFundsError, DuplicateOperationError } from "@genesis/economy";
import { ClaimOnCooldownError } from "@genesis/economy";

const KNOWN_ERRORS = [InsufficientFundsError, DuplicateOperationError, ClaimOnCooldownError];

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  for (const ErrorClass of KNOWN_ERRORS) {
    if (err instanceof ErrorClass) {
      return res.status(err instanceof ClaimOnCooldownError ? 429 : 409).json({
        error: err.name,
        message: err.message,
        ...(err instanceof ClaimOnCooldownError ? { nextClaimAt: err.nextClaimAt } : {}),
      });
    }
  }

  console.error("[unhandled_error]", err);
  return res.status(500).json({ error: "internal_server_error" });
}
