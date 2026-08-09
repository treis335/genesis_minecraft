import { PrismaClient } from "@prisma/client";

// Singleton pattern to avoid exhausting DB connections in dev (hot reload)
// and to give the rest of the monorepo a single import point.
declare global {
  // eslint-disable-next-line no-var
  var __genesisPrisma: PrismaClient | undefined;
}

function getPrisma(): PrismaClient {
  if (!global.__genesisPrisma) {
    global.__genesisPrisma = new PrismaClient({
      log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
    });
  }
  return global.__genesisPrisma;
}

// Lazily constructed: importing this module (e.g. just for types/enums like
// `EconomyEventType`) must not, by itself, open a database connection.
// The real client is only created the first time a property on `prisma` is
// actually touched.
export const prisma: PrismaClient = new Proxy({} as PrismaClient, {
  get(_target, prop, receiver) {
    return Reflect.get(getPrisma() as object, prop, receiver);
  },
});

export * from "@prisma/client";
