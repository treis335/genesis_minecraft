# Database

PostgreSQL via Prisma. Schema: `packages/database/prisma/schema.prisma`.

## MVP entities

| Model | Purpose |
|---|---|
| `Player` | One row per Minecraft account (`minecraftUid` is unique). |
| `Wallet` | One per player. Denormalized `balance`, real truth is the ledger. |
| `EconomyEvent` | Append-only ledger. See `docs/economy.md`. |
| `DailyClaim` | One row per successful claim, used to enforce the 24h cooldown. |
| `Land` | Ownable plot, unique per `(planet, x, y, z)`. |
| `Company` | Player-owned business entity. |
| `CompanyMember` | Join table: player ↔ company, with role/salary. |
| `Contract` | Job posting: creator funds a reward, an executor accepts and completes it. |
| `AuditLog` | Admin-action audit trail (spec §48). |

## Money type

All monetary fields are `BigInt`. Never use `Float`/`Decimal` for currency —
avoids floating-point rounding exploits at scale. API responses serialize
`BigInt` as a JSON string (JSON has no native 64-bit int type).

## Migrations

```bash
npm run migrate --workspace packages/database        # dev: interactive migration
npm run migrate:deploy --workspace packages/database  # CI/prod: apply only
```

## Not yet modeled (future milestones)

`star_systems`, `planets` (beyond the single hardcoded MVP planet string),
`organizations` (guilds/factions beyond Company), `ai_agents`,
`ai_memories`, `ai_actions`, `market_orders`, `items`. These will be added
incrementally as their milestones are implemented (see `roadmap.md`) —
deliberately not scaffolded early per spec §71/§72.
