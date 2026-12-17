import { Pool, type QueryResult, type QueryResultRow } from "pg";

declare global {
  var reimaginedLibraryPool: Pool | undefined;
}

export function getPool(): Pool {
  const connectionString = process.env.DATABASE_URL;

  if (!connectionString) {
    throw new Error("DATABASE_URL is missing. Copy .env.example to .env.local and configure PostgreSQL.");
  }

  if (!globalThis.reimaginedLibraryPool) {
    globalThis.reimaginedLibraryPool = new Pool({
      connectionString,
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
    });
  }

  return globalThis.reimaginedLibraryPool;
}

export function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  values: unknown[] = [],
): Promise<QueryResult<T>> {
  return getPool().query<T>(text, values);
}
