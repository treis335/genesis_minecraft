import { EventEmitter } from "node:events";

/**
 * PROJECT GENESIS Event Bus (§42).
 *
 * A simple typed in-process event emitter. Keeping this decoupled from
 * any single feature means new systems (AI agents, admin dashboard,
 * future websocket layer) can subscribe without touching the code that
 * emits the event. When we outgrow a single process, this interface can
 * be swapped for a real message broker (Redis pub/sub, etc.) without
 * changing call sites.
 */
export type GenesisEventMap = {
  PLAYER_JOINED: { playerId: string; username: string };
  PLAYER_LEFT: { playerId: string };
  PLAYER_REGISTERED: { playerId: string; username: string; minecraftUid: string };

  MONEY_CREATED: { walletId: string; amount: string; reason: string };
  MONEY_BURNED: { walletId: string; amount: string; reason: string };
  MONEY_TRANSFERRED: { fromWalletId: string; toWalletId: string; amount: string; reason: string };
  DAILY_CLAIM_SUCCEEDED: { playerId: string; amount: string };
  DAILY_CLAIM_REJECTED: { playerId: string; reason: string };

  COMPANY_CREATED: { companyId: string; ownerId: string; name: string };
  CONTRACT_CREATED: { contractId: string; creatorId: string; reward: string };
  CONTRACT_ACCEPTED: { contractId: string; executorId: string };
  CONTRACT_COMPLETED: { contractId: string; executorId: string; reward: string };

  LAND_PURCHASED: { landId: string; ownerId: string; price: string };

  AI_ACTION_EXECUTED: { agentId: string; action: string; result: "success" | "failure" };
};

class GenesisEventBus {
  private emitter = new EventEmitter();

  constructor() {
    this.emitter.setMaxListeners(50);
  }

  emit<K extends keyof GenesisEventMap>(event: K, payload: GenesisEventMap[K]) {
    this.emitter.emit(event, payload);
  }

  on<K extends keyof GenesisEventMap>(
    event: K,
    handler: (payload: GenesisEventMap[K]) => void,
  ) {
    this.emitter.on(event, handler);
    return () => this.emitter.off(event, handler);
  }
}

export const eventBus = new GenesisEventBus();
