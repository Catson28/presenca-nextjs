// Cria todas as tabelas no Neon a partir de db/schema.sql.
//
// Uso:
//   npm run db:setup
//
// Lê DATABASE_URL do .env.local (ou do terminal). Se as tabelas já existirem, não faz nada
// (é seguro correr mais do que uma vez). Tudo corre numa transacção: ou cria tudo, ou nada.

import { readFileSync } from "node:fs";
import path from "node:path";
import pg from "pg";

const url = process.env.DATABASE_URL;
if (!url) abort("DATABASE_URL em falta (põe-na no .env.local).");

const client = new pg.Client({ connectionString: url });
try {
  await client.connect();
} catch (err) {
  abort(`Não foi possível ligar à base de dados: ${err.message}`);
}

try {
  const where = await client.query(`select current_database() as db, current_user as "user"`);
  console.log(`\nBase de dados: ${where.rows[0].db} (utilizador ${where.rows[0].user})`);

  const exists = await client.query(`select to_regclass('public."user"') is not null as ok`);
  if (exists.rows[0].ok) {
    console.log('✔ As tabelas já existem. Nada a fazer.\n');
  } else {
    const sql = readFileSync(path.join(process.cwd(), "db", "schema.sql"), "utf8");
    await client.query("begin");
    await client.query(sql);
    await client.query("commit");
    const tables = await client.query(
      `select count(*)::int as n from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE'`,
    );
    console.log(`✔ Tabelas criadas: ${tables.rows[0].n}.`);
    console.log("  Próximo passo: npm run db:seed (cria a conta principal).\n");
  }
} catch (err) {
  await client.query("rollback").catch(() => {});
  console.error(`✖ Erro ao criar as tabelas (nada foi alterado): ${err.message}`);
  process.exitCode = 1;
} finally {
  await client.end();
}

function abort(message) {
  console.error(`✖ ${message}`);
  process.exit(1);
}
