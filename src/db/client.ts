import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import * as schema from "./schema";

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error("DATABASE_URL must be set to connect to Postgres");
}

const client = postgres(databaseUrl, {
  prepare: false,
  max: 5,
});

export const db = drizzle(client, { schema });
