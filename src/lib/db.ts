import "server-only";

import { Pool, types, type PoolClient, type QueryResultRow } from "pg";

/**
 * Ligação ao Postgres do Neon. Usa a connection string *pooled* do Neon
 * (o host tem "-pooler" e ?sslmode=require), ideal para funções serverless da Vercel.
 * Um único Pool por instância (sobrevive ao hot reload em desenvolvimento).
 */
const globalForDb = globalThis as unknown as { pgPool?: Pool; authPool?: Pool };

// Na app, datas e contagens chegam como texto/números simples (como no Supabase),
// para passarem sem surpresas do servidor para o browser.
const appTypes = {
  getTypeParser: ((oid: number, format?: "text" | "binary") => {
    if (oid === 1184 || oid === 1114) return (v: string) => new Date(v).toISOString(); // timestamptz / timestamp
    if (oid === 20) return (v: string) => Number(v); // bigint (count)
    if (oid === 1082) return (v: string) => v; // date: fica "AAAA-MM-DD"
    return types.getTypeParser(oid, format);
  }) as typeof types.getTypeParser,
};

function createPool(withAppTypes: boolean): Pool {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL em falta. Ver .env.example.");
  return new Pool({
    connectionString,
    max: 5,
    idleTimeoutMillis: 10_000,
    ...(withAppTypes ? { types: appTypes } : {}),
  });
}

/** Pool das consultas da app. */
export function getPool(): Pool {
  return (globalForDb.pgPool ??= createPool(true));
}

/** Pool do Better Auth (tipos por omissão: o Better Auth espera objectos Date). */
export function getAuthPool(): Pool {
  return (globalForDb.authPool ??= createPool(false));
}

export async function query<T extends QueryResultRow = QueryResultRow>(text: string, params: unknown[] = []): Promise<T[]> {
  const res = await getPool().query<T>(text, params);
  return res.rows;
}

export async function queryOne<T extends QueryResultRow = QueryResultRow>(text: string, params: unknown[] = []): Promise<T | null> {
  const rows = await query<T>(text, params);
  return rows[0] ?? null;
}

/** Corre `fn` numa transacção: ou fica tudo gravado, ou nada muda. */
export async function transaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query("begin");
    const result = await fn(client);
    await client.query("commit");
    return result;
  } catch (err) {
    await client.query("rollback").catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}
