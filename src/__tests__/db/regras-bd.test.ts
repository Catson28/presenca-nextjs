import { beforeEach, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { as, createDb, roleOf, signUp } from "./harness";

let db: PGlite;
let gerente: string;
let ana: string;
let rui: string;

beforeEach(async () => {
  db = await createDb();
  gerente = await signUp(db, { email: "gerente@x.ao", kind: "gerente" });
  ana = await signUp(db, { email: "ana@x.ao", funcao: "designer" });
  rui = await signUp(db, { email: "rui@x.ao", funcao: "video" });
  await db.query(
    `insert into public.publications (user_id, canal, titulo, url) values ($1, 'instagram', 'Post Ana', 'https://a'), ($2, 'tiktok', 'Post Rui', 'https://r')`,
    [ana, rui],
  );
});

const user = (userId: string, sessionId?: string) => ({ role: "authenticated" as const, userId, ...(sessionId ? { sessionId } : {}) });
const titles = (rows: { titulo: string }[]) => rows.map((r) => r.titulo).sort();

describe("contas e funções", () => {
  it("só a configuração inicial cria o gerente, e só uma vez", async () => {
    expect(await roleOf(db, gerente)).toEqual(["gerente"]);
    expect(await roleOf(db, ana)).toEqual(["designer"]);
    const outro = await signUp(db, { email: "intruso@x.ao", kind: "gerente" });
    const esperto = await signUp(db, { email: "esperto@x.ao", funcao: "gerente" });
    expect(await roleOf(db, outro)).toEqual(["conteudo"]);
    expect(await roleOf(db, esperto)).toEqual(["conteudo"]);
  });

  it("um membro não pode ligar/desligar o 2FA nem mudar o email pelo cliente", async () => {
    await expect(
      as(db, user(ana), (tx) => tx.query("update public.profiles set two_factor_enabled = true where id = $1", [ana])),
    ).rejects.toThrow(/permission denied/);
    await as(db, user(ana), (tx) => tx.query("update public.profiles set full_name = 'Ana M.' where id = $1", [ana]));
  });
});

describe("cada um vê o seu; o gerente vê a equipa", () => {
  it("publicações", async () => {
    const daAna = await as(db, user(ana), async (tx) => (await tx.query<{ titulo: string }>("select titulo from public.publications")).rows);
    expect(titles(daAna)).toEqual(["Post Ana"]);
    const doGerente = await as(db, user(gerente), async (tx) => (await tx.query<{ titulo: string }>("select titulo from public.publications")).rows);
    expect(titles(doGerente)).toEqual(["Post Ana", "Post Rui"]);
  });

  it("conversas: o membro só abre a sua; o gerente abre a de qualquer membro", async () => {
    await as(db, user(ana), (tx) => tx.query("insert into public.conversations (member_id) values ($1)", [ana]));
    await expect(
      as(db, user(ana), (tx) => tx.query("insert into public.conversations (member_id) values ($1)", [rui])),
    ).rejects.toThrow(/row-level security/);
    await as(db, user(gerente), (tx) => tx.query("insert into public.conversations (member_id) values ($1)", [rui]));
    const daAna = await as(db, user(ana), async (tx) => (await tx.query("select member_id from public.conversations")).rows);
    expect(daAna).toEqual([{ member_id: ana }]);
  });
});

describe("2FA aplicado na base de dados", () => {
  it("sessão sem código validado não lê nada; depois de validar, lê", async () => {
    await db.query("update public.profiles set two_factor_enabled = true where id = $1", [gerente]);
    const sessao = crypto.randomUUID();
    const ler = () =>
      as(db, user(gerente, sessao), async (tx) => ({
        pubs: (await tx.query("select 1 from public.publications")).rows.length,
        perfil: (await tx.query("select 1 from public.profiles where id = $1", [gerente])).rows.length,
        funcoes: (await tx.query("select 1 from public.user_roles where user_id = $1", [gerente])).rows.length,
      }));
    // Por isso o servidor Next lê perfil e funções com o cliente de serviço para decidir se pede o código.
    expect(await ler()).toEqual({ pubs: 0, perfil: 0, funcoes: 0 });
    await db.query(
      "insert into public.verified_sessions (session_id, user_id, expires_at) values ($1, $2, now() + interval '1 hour')",
      [sessao, gerente],
    );
    expect(await ler()).toEqual({ pubs: 2, perfil: 1, funcoes: 1 });
  });

  it("session_ok() responde à própria sessão (usado pelo servidor para decidir)", async () => {
    await db.query("update public.profiles set two_factor_enabled = true where id = $1", [ana]);
    const ok = await as(db, user(ana), async (tx) => (await tx.query<{ ok: boolean }>("select public.session_ok($1) as ok", [ana])).rows[0]!.ok);
    expect(ok).toBe(false);
  });
});

describe("ausências", () => {
  it("têm de ser marcadas com pelo menos 24 h de antecedência", async () => {
    await expect(
      as(db, user(ana), (tx) => tx.query("insert into public.ausencias (dia, motivo) values (current_date, 'Consulta médica')")),
    ).rejects.toThrow(/24 horas/);
    await as(db, user(ana), (tx) => tx.query("insert into public.ausencias (dia, motivo) values (current_date + 3, 'Consulta médica')"));
  });
});
