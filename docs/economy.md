# Economy

Currency: **Genesis Credits ($G)**. Purely virtual, not redeemable for real
money, integer-only (stored as `BigInt`, no floating point — avoids rounding
exploits).

## The ledger is the source of truth

`wallet.balance` is a denormalized cache for fast reads. The real source of
truth is the append-only `economy_events` table. Every single balance change
in the game must produce exactly one `EconomyEvent` row. Rows are never
mutated or deleted. `recomputeBalanceFromLedger()` in `packages/economy` can
recompute any wallet's balance purely from the ledger, for audits.

Event types (spec §15):

- `MONEY_CREATED` — minted from nothing (daily claim, admin grant)
- `MONEY_TRANSFERRED` — player-to-player or player-to-company
- `MONEY_BURNED` — removed from circulation (fees, sinks)
- `MONEY_TAXED` — same as burn, tagged separately for reporting
- `MONEY_REWARDED` — payout for existing value (contract completion)
- `MONEY_SPENT` — reserved for future direct purchases

## Anti-exploit

- All ledger functions run inside a single Prisma transaction (atomic
  read-check-write), preventing race conditions from concurrent requests.
- Optional `reference` field on every operation acts as an idempotency key —
  a duplicate reference throws `DuplicateOperationError` instead of applying
  twice. Used for daily claims (`daily_claim:<claimId>`) and contract payouts
  (`contract_complete:<contractId>`).
- `transferMoney` / `burnMoney` throw `InsufficientFundsError` before any
  write happens if the source wallet can't cover the amount — balances can
  never go negative.

## Daily Claim (spec §17-18)

Fixed amount (`DAILY_CLAIM_AMOUNT`, default 500 $G), identical for every
player regardless of planet, city, profession, or premium status. Cooldown is
enforced server-side using the timestamp of the player's last `DailyClaim`
row compared to the server's own clock — the client can never manipulate
this. See `packages/economy/src/dailyClaim.ts`.

## Money sinks (spec §19)

Currently implemented: marketplace/contract transfer fee (`feePercent` param
on `transferMoney`, burns a percentage instead of delivering it). Planned:
land purchase fees, company creation fees, vehicle registration, licences.

## Metrics (spec §16/§20)

`GET /api/v1/economy` returns: total money created/burned/transferred, money
created in the last 24h, current supply, average wealth, median wealth,
player count. Computed live from the ledger and current wallet balances —
see `packages/economy/src/metrics.ts`.

## Fairness (spec §21-22)

Free players can fully participate in the economy (work, contracts,
companies, land). Premium is scoped to cosmetics/convenience — nothing here
currently grants a free player a worse economic ceiling than a premium one.
