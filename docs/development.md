# Development

## Setup

```bash
cp .env.example .env
docker compose up -d db redis
npm install
npm run db:generate --workspace packages/database
npm run migrate --workspace packages/database
npm run dev:api
```

## Conventions

- **Commits**: Conventional Commits style (`feat:`, `fix:`, `docs:`, ...),
  one logical change per commit (spec §7).
- **Money**: always `BigInt`, never `number`/`Float` for currency.
- **Ledger**: never write to `wallet.balance` directly — always go through
  `packages/economy`'s functions so an `EconomyEvent` is always recorded.
- **No secrets in git**: only `.env.example` is tracked. Real values live in
  a local `.env` (gitignored) or deployment secrets.
- **No permanent TODOs/mocks**: per spec §72, temporary implementations must
  be documented with an issue reference, not left silently.

## Testing

```bash
npm test
```

- Unit tests run with no external dependencies (economy ledger uses an
  in-memory fake of the Prisma transaction client).
- Integration tests (`apps/api/test/integration.test.ts`) auto-skip unless
  `DATABASE_URL` is set — run `docker compose up -d db` and apply migrations
  first to exercise them.

## Adding a new package

Follow the existing `packages/*` layout: its own `package.json` (name
`@genesis/<name>`), `tsconfig.json` extending `tsconfig.base.json`, source in
`src/`. Add it to the relevant app's dependencies as `"@genesis/<name>": "*"`
(npm workspaces resolve this to the local package).
