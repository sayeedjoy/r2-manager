import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import * as schema from "./schema";
import type { Env } from "../config";

let sqlClient: postgres.Sql | undefined;
let dbInstance: ReturnType<typeof drizzle<typeof schema>> | undefined;

/**
 * Vercel functions are short-lived, so use a small pool there; Dokploy runs a
 * long-lived Node process and can hold more connections.
 * R6.3: on Vercel the connection goes through a pooler, and a transaction-mode pooler hands each query to whichever
 * backend is free, so prepared statements are turned off there.
 */
export function postgresOptions(isServerless: boolean): postgres.Options<Record<string, never>> {
  return isServerless ? { max: 1, idle_timeout: 20, prepare: false } : { max: 10 };
}

export function createDb(env: Env) {
  if (dbInstance) return dbInstance;
  sqlClient = postgres(env.DATABASE_URL, postgresOptions(!!process.env.VERCEL));
  dbInstance = drizzle(sqlClient, { schema });
  return dbInstance;
}

export async function closeDb(): Promise<void> {
  await sqlClient?.end({ timeout: 5 });
  sqlClient = undefined;
  dbInstance = undefined;
}

export type Database = ReturnType<typeof createDb>;
export type DatabaseTransaction = Parameters<Parameters<Database["transaction"]>[0]>[0];
