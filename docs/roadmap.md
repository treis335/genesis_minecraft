# Roadmap

Tracking against the milestones defined in the master prompt (§58).

- [x] **Milestone 0 — Foundation**: monorepo, TypeScript, Docker, Postgres,
      Redis, lint/format, testing, env config, CI.
- [~] **Milestone 1 — Backend (core)**: API, database, migrations, players,
      wallets, ledger, transactions. *Done: players, wallets, ledger, daily
      claim, contracts, economy metrics. Not yet: real auth/JWT beyond the
      plugin shared-secret.*
- [~] **Milestone 2 — Minecraft**: Paper plugin skeleton exists (join
      registration, `/genesis`, `/balance`, `/claim`). Not yet built/tested
      against a live Paper server.
- [x] **Milestone 3 — Economy**: currency, wallet, ledger, taxes/burns
      (fee-on-transfer), daily claim, economy analytics endpoint.
- [x] **Milestone 4 — Land**: browse/get, admin plot creation, primary
      purchase (burns price — money sink), owner resale with marketplace
      fee, list-for-sale. Permission *storage* exists (`permissions` JSON
      set on purchase); permission *enforcement* against in-game build/break
      actions happens once the plugin sends those events (Milestone 2 follow-up).
- [~] **Milestone 5 — Jobs**: contracts (create/accept/complete) implemented.
      Professions and reputation effects not yet built.
- [~] **Milestone 6 — Companies**: schema + membership model exist. Creation
      API, treasury operations, and company-funded contracts not yet built.
- [ ] **Milestone 7 — Marketplace**: not started.
- [ ] **Milestone 8 — Web**: not started.
- [ ] **Milestone 9 — Admin**: not started.
- [ ] **Milestone 10 — First AI agent**: not started.

Legend: `[x]` done · `[~]` partially done · `[ ]` not started.

## Immediate next steps

1. Company creation + treasury endpoints.
2. Marketplace listings with the existing `transferMoney` fee mechanism.
3. Minimal Next.js web app reading from the existing API.
4. Build and smoke-test the Minecraft plugin against a real Paper server.
5. Land build/break permission enforcement wired into the plugin.
