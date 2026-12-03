// Seeder: cria (ou corrige) a conta principal da Presença — o gerente.
//
// Uso:
//   npm run db:seed
//
// Lê do .env.local (ou das variáveis do terminal):
//   DATABASE_URL     connection string do Neon (obrigatória)
//   GERENTE_EMAIL    email do gerente (obrigatório)
//   SEED_PASSWORD    palavra-passe inicial (opcional; se faltar, é gerada uma e mostrada UMA vez)
//   SEED_NAME        nome a mostrar (opcional; por omissão "Gerente")
//
// Pode correr várias vezes sem duplicar nada: se a conta já existir, confirma o email,
// passa a função dele para "gerente" e (só se SEED_PASSWORD estiver definida) troca a palavra-passe.

import pg from "pg";
import { generateId } from "better-auth";
import { generateRandomString, hashPassword } from "better-auth/crypto";

const ROLE = "gerente";
const EMAIL_VAR = "GERENTE_EMAIL";
const DEFAULT_NAME = "Gerente";

const url = process.env.DATABASE_URL;
const email = process.env[EMAIL_VAR]?.trim().toLowerCase();
const name = process.env.SEED_NAME?.trim() || DEFAULT_NAME;
let password = process.env.SEED_PASSWORD;
const generated = !password;

if (!url) abort("DATABASE_URL em falta (põe-na no .env.local).");
if (!email) abort(`${EMAIL_VAR} em falta (põe-na no .env.local).`);
if (password && password.length < 8) abort("SEED_PASSWORD tem de ter pelo menos 8 caracteres.");
if (!password) password = generateRandomString(16, "a-z", "A-Z", "0-9");

const client = new pg.Client({ connectionString: url });
try {
  await client.connect();
} catch (err) {
  abort(`Não foi possível ligar à base de dados: ${err.message}`);
}

const ready = await client.query(`select to_regclass('public."user"') is not null as ok`);
if (!ready.rows[0].ok) {
  await client.end();
  abort("As tabelas ainda não existem nesta base de dados. Corre primeiro: npm run db:setup");
}

try {
  await client.query("begin");

  // Só pode existir um gerente: se já houver outro, pára sem mexer em nada.
  const other = await client.query(
    `select u.email from user_roles r join "user" u on u.id = r.user_id where r.role = $1 and lower(u.email) <> $2`,
    [ROLE, email],
  );
  if (other.rowCount) throw new Error(`Já existe outro ${ROLE}: ${other.rows[0].email}. Nada foi alterado.`);

  const existing = await client.query(`select id from "user" where lower(email) = $1`, [email]);
  let userId;
  let created = false;

  if (existing.rowCount) {
    userId = existing.rows[0].id;
    await client.query(`update "user" set "emailVerified" = true, "updatedAt" = now() where id = $1`, [userId]);
  } else {
    userId = generateId();
    created = true;
    await client.query(
      `insert into "user" (id, name, email, "emailVerified", "createdAt", "updatedAt") values ($1, $2, $3, true, now(), now())`,
      [userId, name, email],
    );
  }

  // Conta de email + palavra-passe (o mesmo formato que o Better Auth cria no registo).
  const account = await client.query(`select id from account where "userId" = $1 and "providerId" = 'credential'`, [userId]);
  if (!account.rowCount) {
    await client.query(
      `insert into account (id, "accountId", "providerId", "userId", password, "createdAt", "updatedAt")
       values ($1, $2, 'credential', $2, $3, now(), now())`,
      [generateId(), userId, await hashPassword(password)],
    );
  } else if (!generated) {
    await client.query(`update account set password = $1, "updatedAt" = now() where id = $2`, [await hashPassword(password), account.rows[0].id]);
  }
  const passwordSet = !account.rowCount || !generated;

  await client.query(`insert into profiles (user_id) values ($1) on conflict (user_id) do nothing`, [userId]);
  // Cada pessoa tem uma só função: a conta passa a ser só gerente.
  await client.query(`delete from user_roles where user_id = $1 and role <> $2`, [userId, ROLE]);
  await client.query(`insert into user_roles (user_id, role) values ($1, $2) on conflict do nothing`, [userId, ROLE]);

  await client.query("commit");

  console.log(`\n✔ ${created ? "Conta criada" : "Conta actualizada"}: ${email} (${ROLE}, email confirmado)`);
  if (passwordSet) {
    console.log(generated ? `  Palavra-passe gerada (guarda-a agora, não volta a aparecer): ${password}` : "  Palavra-passe: a de SEED_PASSWORD");
    console.log("  Depois de entrar, podes mudá-la em Conta → Alterar palavra-passe.");
  } else {
    console.log("  A palavra-passe não foi mexida (define SEED_PASSWORD para a trocar).");
  }
  console.log();
} catch (err) {
  await client.query("rollback").catch(() => {});
  console.error(`✖ ${err.message}`);
  process.exitCode = 1;
} finally {
  await client.end();
}

function abort(message) {
  console.error(`✖ ${message}`);
  process.exit(1);
}
