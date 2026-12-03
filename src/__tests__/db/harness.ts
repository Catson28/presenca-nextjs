// Postgres real (PGlite, em memória) com o mínimo do Supabase que as migrações usam:
// esquema auth (users, uid(), jwt()), papéis anon/authenticated/service_role.
import { readFileSync } from "node:fs";
import path from "node:path";
import { PGlite, type Transaction } from "@electric-sql/pglite";

const MIGRATIONS = [
  "0000_migration.sql",
  "0001_smart_prazos_ausencias.sql",
  "0002_publication_smart_goal.sql",
  "0003_restrict_profile_and_role_reads.sql",
  "0004_auth_2fa_chat.sql",
];

const SUPABASE_STUB = `
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema auth;
grant usage on schema auth to anon, authenticated, service_role;
grant usage on schema public to anon, authenticated, service_role;
create table auth.users (
  id uuid primary key default gen_random_uuid(),
  email text,
  raw_user_meta_data jsonb not null default '{}'::jsonb
);
create function auth.jwt() returns jsonb language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb
$$;
create function auth.uid() returns uuid language sql stable as $$
  select nullif(auth.jwt() ->> 'sub', '')::uuid
$$;
grant execute on function auth.jwt() to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated, service_role;
`;

export type Actor =
  | { role: "anon" }
  | { role: "service_role" }
  | { role: "authenticated"; userId: string; sessionId?: string };

export async function createDb(migrations = MIGRATIONS) {
  const db = new PGlite();
  await db.exec(SUPABASE_STUB);
  for (const file of migrations) {
    const sql = readFileSync(path.join(process.cwd(), "supabase/migrations", file), "utf8");
    await db.exec(sql);
  }
  return db;
}

/** Corre `fn` numa transacção com as permissões de `actor` (como o PostgREST faz). */
export async function as<T>(db: PGlite, actor: Actor, fn: (tx: Transaction) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    const claims =
      actor.role === "authenticated"
        ? { sub: actor.userId, role: "authenticated", session_id: actor.sessionId ?? crypto.randomUUID() }
        : { role: actor.role };
    await tx.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(claims)]);
    await tx.exec(`set local role ${actor.role}`);
    return fn(tx);
  });
}

/** Regista uma conta como o Supabase Auth faz: o trigger cria o perfil e a função. */
export async function signUp(
  db: PGlite,
  opts: { email: string; nome?: string; kind?: "gerente" | "membro"; funcao?: string },
) {
  const meta = { full_name: opts.nome ?? opts.email.split("@")[0], signup_kind: opts.kind ?? "membro", ...(opts.funcao ? { funcao: opts.funcao } : {}) };
  const { rows } = await db.query<{ id: string }>(
    "insert into auth.users (email, raw_user_meta_data) values ($1, $2::jsonb) returning id",
    [opts.email, JSON.stringify(meta)],
  );
  return rows[0]!.id;
}

export async function roleOf(db: PGlite, userId: string) {
  const { rows } = await db.query<{ role: string }>("select role from public.user_roles where user_id = $1", [userId]);
  return rows.map((r) => r.role);
}
