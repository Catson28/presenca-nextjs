"use server";

import { query, queryOne, transaction } from "@/lib/db";
import { AccessError, requireUser, run } from "@/lib/guards";

/**
 * Dados e acções da app. As regras são as mesmas das antigas políticas RLS:
 *  - cada pessoa vê e regista só o que é seu;
 *  - o gerente vê tudo e define metas para qualquer pessoa.
 */

export type Canal = "instagram" | "facebook" | "tiktok" | "youtube";
export type Metrica = "publicacoes" | "gostos" | "visualizacoes" | "seguidores" | "mensagens" | "clientes";
export type Periodo = "post" | "diaria" | "semanal" | "mensal" | "anual";

export type Goal = {
  id: string;
  user_id: string;
  metrica: Metrica;
  periodo: Periodo;
  canal: Canal | null;
  alvo: number;
  created_by: string;
  created_at: string;
  tipo: string;
  prazo_horas: number;
  inicio: string;
  fim: string | null;
  fechada: boolean;
  resultado: number | null;
};

export type PubRow = {
  id: string;
  user_id: string;
  canal: Canal;
  titulo: string;
  url: string;
  publicado_em: string;
  gostos: number;
  visualizacoes: number;
  seguidores: number;
  mensagens: number;
  clientes: number;
  created_at: string;
  publicado_at: string;
  resultados_ok: boolean;
  goal_id: string | null;
};

export type Ausencia = { id: string; user_id: string; dia: string; motivo: string; created_at: string };

const CANAIS = new Set(["instagram", "facebook", "tiktok", "youtube"]);
const METRICAS = new Set(["publicacoes", "gostos", "visualizacoes", "seguidores", "mensagens", "clientes"]);
const PERIODOS = new Set(["post", "diaria", "semanal", "mensal", "anual"]);
const DATA = /^\d{4}-\d{2}-\d{2}$/;
const isUuid = (s: unknown): s is string => typeof s === "string" && /^[0-9a-f-]{36}$/i.test(s);
const inteiro = (v: unknown) => Math.max(0, Math.trunc(Number(v) || 0));

/** Tudo o que o utilizador pode ver: o gerente vê a equipa inteira, os outros só o seu. */
export async function getDados() {
  return run(async () => {
    const s = await requireUser();
    const filtro = s.gerente ? "" : "where user_id = $1";
    const params = s.gerente ? [] : [s.userId];
    const [pessoas, pubs, metas, ausencias] = await Promise.all([
      query<{ id: string; nome: string; funcao: string }>(
        `select u.id, u.name as nome, coalesce(r.role::text, 'conteudo') as funcao
         from "user" u left join user_roles r on r.user_id = u.id
         ${s.gerente ? "" : "where u.id = $1"}
         order by u.name`,
        params,
      ),
      query<PubRow>(`select * from publications ${filtro} order by publicado_at desc`, params),
      query<Goal>(`select * from goals ${filtro} order by created_at`, params),
      query<Ausencia>(`select * from ausencias ${filtro} order by dia`, params),
    ]);
    return { pessoas, pubs, metas, ausencias };
  });
}

export async function criarPublicacao(f: { titulo: string; url: string; canal: string; publicado_em: string; goal_id: string | null }) {
  return run(async () => {
    const s = await requireUser();
    const titulo = f.titulo.trim();
    if (!titulo) throw new AccessError("Escreve o título.");
    if (!/^https?:\/\//i.test(f.url)) throw new AccessError("O link tem de começar por http:// ou https://");
    if (!CANAIS.has(f.canal)) throw new AccessError("Canal inválido.");
    if (!DATA.test(f.publicado_em)) throw new AccessError("Data inválida.");
    // A meta associada tem de ser do próprio.
    let goalId: string | null = null;
    if (isUuid(f.goal_id)) {
      const g = await queryOne(`select 1 from goals where id = $1 and user_id = $2`, [f.goal_id, s.userId]);
      if (g) goalId = f.goal_id;
    }
    await query(
      `insert into publications (user_id, titulo, url, canal, publicado_em, goal_id) values ($1, $2, $3, $4, $5, $6)`,
      [s.userId, titulo, f.url.trim(), f.canal, f.publicado_em, goalId],
    );
    return null;
  });
}

type Numeros = { gostos: number; visualizacoes: number; seguidores: number; mensagens: number; clientes: number };

/** Resultados reais de uma publicação (só o autor). */
export async function guardarResultados(pubId: string, v: Numeros) {
  return run(async () => {
    const s = await requireUser();
    const r = await query(
      `update publications set gostos = $3, visualizacoes = $4, seguidores = $5, mensagens = $6, clientes = $7, resultados_ok = true
       where id = $1 and user_id = $2 returning id`,
      [isUuid(pubId) ? pubId : null, s.userId, inteiro(v.gostos), inteiro(v.visualizacoes), inteiro(v.seguidores), inteiro(v.mensagens), inteiro(v.clientes)],
    );
    if (!r.length) throw new AccessError("Publicação não encontrada.");
    return null;
  });
}

/** Fecha a meta principal com o resultado alcançado (o próprio ou o gerente). */
export async function fecharMeta(goalId: string, resultado: number) {
  return run(async () => {
    const s = await requireUser();
    const r = await query(
      `update goals set fechada = true, resultado = $3 where id = $1 and ($4 or user_id = $2) returning id`,
      [isUuid(goalId) ? goalId : null, s.userId, inteiro(resultado), s.gerente],
    );
    if (!r.length) throw new AccessError("Meta não encontrada.");
    return null;
  });
}

/** Dia sem conteúdo (a base de dados exige 24 h de antecedência e um motivo). */
export async function marcarAusencia(dia: string, motivo: string) {
  return run(async () => {
    const s = await requireUser();
    if (!DATA.test(dia)) throw new AccessError("Data inválida.");
    await query(`insert into ausencias (user_id, dia, motivo) values ($1, $2, $3)`, [s.userId, dia, motivo]);
    return null;
  });
}

export type NovaMeta = {
  user_id: string;
  tipo: string;
  metrica: string;
  alvo: number;
  periodo: string;
  inicio?: string;
  fim?: string;
  prazo_horas?: number;
};

/** Grava metas (todas ou nenhuma). Cada um define as suas; o gerente define as de qualquer pessoa. */
export async function criarMetas(metas: NovaMeta[]) {
  return run(async () => {
    const s = await requireUser();
    for (const m of metas) {
      if (m.user_id !== s.userId && !s.gerente) throw new AccessError("Só o gerente define metas de outras pessoas.");
      if (!METRICAS.has(m.metrica) || !PERIODOS.has(m.periodo) || !(m.alvo > 0)) throw new AccessError("Meta inválida.");
      if ((m.inicio && !DATA.test(m.inicio)) || (m.fim && !DATA.test(m.fim))) throw new AccessError("Data inválida.");
    }
    await transaction(async (db) => {
      for (const m of metas) {
        await db.query(
          `insert into goals (user_id, tipo, metrica, alvo, periodo, inicio, fim, prazo_horas, created_by)
           values ($1, $2, $3, $4, $5, coalesce($6::date, current_date), $7, coalesce($8, 24), $9)`,
          [m.user_id, m.tipo, m.metrica, Math.trunc(m.alvo), m.periodo, m.inicio ?? null, m.fim ?? null, m.prazo_horas ?? null, s.userId],
        );
      }
    });
    return null;
  });
}

export async function atualizarNome(nome: string) {
  return run(async () => {
    const s = await requireUser();
    const limpo = nome.trim();
    if (!limpo || limpo.length > 120) throw new AccessError("O nome tem de ter entre 1 e 120 caracteres.");
    await query(`update "user" set name = $1, "updatedAt" = now() where id = $2`, [limpo, s.userId]);
    return null;
  });
}

/** Já existe gerente? (o ecrã de entrada só mostra a "configuração inicial" enquanto não existir) */
export async function gerenteExiste(): Promise<boolean> {
  try {
    const r = await queryOne<{ ok: boolean }>(`select exists (select 1 from user_roles where role = 'gerente') as ok`);
    return r?.ok ?? true;
  } catch {
    return true;
  }
}
