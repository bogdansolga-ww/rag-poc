export const AI_MODELS = {
  EMBEDDING: "text-embedding-3-small",
  CHAT: "gpt-4.1",
} as const;

export const DB_POOL = {
  MIN_CONNECTIONS: 2,
  MAX_CONNECTIONS_DEV: 3,
  MAX_CONNECTIONS_CAP: 20,
  IDLE_TIMEOUT_MS: 30_000,
  CONNECTION_TIMEOUT_MS: 10_000,
} as const;
