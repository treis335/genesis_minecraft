/**
 * Centralised env access. Every config value the rest of the monorepo
 * needs should be read through here instead of `process.env` directly,
 * so defaults and required-var errors live in exactly one place.
 */
function optionalEnv(key: string, fallback: string): string {
  return process.env[key] ?? fallback;
}

function requiredEnv(key: string): string {
  const value = process.env[key];
  if (!value) {
    throw new Error(
      `Missing required environment variable "${key}". See .env.example.`,
    );
  }
  return value;
}

export const config = {
  nodeEnv: optionalEnv("NODE_ENV", "development"),
  api: {
    port: Number(optionalEnv("API_PORT", "4000")),
  },
  database: {
    // Only required at the moment something actually needs it —
    // avoids crashing tools that don't touch the DB.
    url: () => requiredEnv("DATABASE_URL"),
  },
  economy: {
    dailyClaimAmount: BigInt(optionalEnv("DAILY_CLAIM_AMOUNT", "500")),
    marketplaceFeePercent: Number(optionalEnv("MARKETPLACE_FEE_PERCENT", "5")),
  },
  auth: {
    jwtSecret: optionalEnv("JWT_SECRET", "dev-only-insecure-secret"),
    // Shared secret the Minecraft plugin uses to authenticate to the API.
    pluginApiKey: optionalEnv("GENESIS_API_KEY", "dev-only-insecure-secret"),
  },
  ai: {
    provider: optionalEnv("AI_PROVIDER", "deepseek"),
    apiKey: optionalEnv("AI_API_KEY", ""),
    model: optionalEnv("AI_MODEL", "deepseek-chat"),
  },
};
