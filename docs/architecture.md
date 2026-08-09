# Architecture

## Principle: server is the source of truth

The Minecraft client is never trusted for money, ownership, contracts,
rewards, permissions, or claims (spec §12). The plugin only displays what the
backend API returns and forwards player actions to it.

## Current shape (MVP)

```
Minecraft Client
      │
Paper Minecraft Server
      │
Genesis Plugin (Java) ──HTTP──> Backend API (Express/TS)
                                       │
                                 PostgreSQL (Prisma)
```

The backend is a **modular monolith** (spec §71): one Express process, but
internally split into packages with clear boundaries so pieces can be
extracted into services later if/when there's a real scaling reason:

- `packages/database` — Prisma schema + client. Nothing else touches SQL directly.
- `packages/economy` — all money movement logic. Pure-ish functions that take
  a Prisma transaction client, so they're usable both from the API and later
  from an AI agent's tools without duplicating logic.
- `packages/shared` — env config and the in-process event bus.
- `apps/api` — HTTP transport layer: routes validate input (zod), call into
  `@genesis/economy` / `@genesis/database`, and serialize responses.

## Event bus (spec §42)

`packages/shared/src/events.ts` exports a typed in-process event emitter.
Routes emit events (`PLAYER_REGISTERED`, `DAILY_CLAIM_SUCCEEDED`,
`CONTRACT_COMPLETED`, ...) after a successful operation. This lets future
systems (AI agents reacting to world events, the admin dashboard's live feed,
a websocket layer) subscribe without modifying the code that emits them. When
the monolith needs to become multiple processes, this interface can be
swapped for Redis pub/sub without changing call sites.

## Why a modular monolith and not microservices yet

Per spec §71: no premature service splitting. A single deployable API is
simpler to develop, test, and deploy at MVP scale (tens to low-thousands of
players). Splitting happens when there's an actual reason (scale, isolation,
team boundaries) — not by default.

## Data model

See [`database.md`](database.md).

## Economy

See [`economy.md`](economy.md).
