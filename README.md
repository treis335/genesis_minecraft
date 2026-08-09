# PROJECT GENESIS

A persistent Minecraft-based multiplayer universe with a real backend economy,
land ownership, jobs, contracts, companies, and (eventually) autonomous AI
agents. Minecraft is the visual interface; the backend is the source of truth
for everything that matters (money, ownership, contracts).

> Status: **MVP in progress.** See [`docs/roadmap.md`](docs/roadmap.md) for the
> current milestone.

## Architecture

```
Minecraft Client → Paper Server → Genesis Plugin → Backend API → PostgreSQL
                                                        ↓
                                                  Economy / Game Systems
```

See [`docs/architecture.md`](docs/architecture.md) for details.

## Monorepo layout

```
apps/
  api/     Express + TypeScript backend (source of truth)
  web/     Next.js public website (not yet implemented)
  admin/   Admin dashboard (not yet implemented)
minecraft/
  genesis-plugin/  Paper plugin — thin client that talks to the API
packages/
  database/  Prisma schema + client
  economy/   Ledger, daily claim, economy metrics (pure logic, unit tested)
  game-core/ (reserved for land/jobs/companies logic as it's built)
  ai-core/   (reserved for AI agents)
  shared/    Config, event bus
  types/     Shared DTOs between API and frontends
infra/
  docker/    Dockerfiles
docs/        Architecture, economy, roadmap, etc.
```

## Requirements

- Node.js 20+
- Docker + Docker Compose
- Java 17 + Gradle (only needed to build the Minecraft plugin)

## Local development

```bash
cp .env.example .env

# start Postgres + Redis
docker compose up -d db redis

npm install
npm run db:generate --workspace packages/database
npm run migrate --workspace packages/database

npm run dev:api
```

The API runs on `http://localhost:4000` by default. Health check: `GET /health`.

## Running tests

```bash
npm test
```

Unit tests (economy ledger, health check) run without a database.
Integration tests (`apps/api/test/integration.test.ts`) run automatically once
`DATABASE_URL` is set and migrations have been applied.

## Building the Minecraft plugin

```bash
cd minecraft/genesis-plugin
gradle build
```

Copy the resulting jar from `build/libs/` into your Paper server's `plugins/`
folder, then edit `config.yml` to point at your running API instance.

## Environment variables

See [`.env.example`](.env.example). Never commit real secrets — only
`.env.example` with placeholder values is tracked in git.

## Documentation

- [`docs/architecture.md`](docs/architecture.md)
- [`docs/economy.md`](docs/economy.md)
- [`docs/database.md`](docs/database.md)
- [`docs/roadmap.md`](docs/roadmap.md)
- [`docs/development.md`](docs/development.md)
