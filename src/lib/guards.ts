import "server-only";

import { getAppSession } from "@/data/security";
import { query } from "@/lib/db";

/**
 * Regras de acesso (antes eram as políticas RLS e "exige 2fa" do Supabase). Todas as server
 * actions passam por aqui: sessão válida + 2FA cumprido + função certa.
 */

export class AccessError extends Error {}

export type Result<T = null> = { ok: true; data: T } | { ok: false; error: string };

export async function requireUser() {
  const s = await getAppSession();
  if (!s) throw new AccessError("Sessão expirada. Volta a entrar.");
  if (s.security.needsTwoFactor) throw new AccessError("Valida primeiro o código de verificação em dois passos.");
  return { ...s, gerente: s.security.roles.includes("gerente") };
}

export async function requireGerente() {
  const s = await requireUser();
  if (!s.gerente) throw new AccessError("Só o gerente pode fazer isto.");
  return s;
}

type PgError = { message?: string; code?: string; constraint?: string };

/** Traduz erros (acesso, regras da base de dados) para mensagens claras. */
export function errorMessage(err: unknown): string {
  if (err instanceof AccessError) return err.message;
  const e = (err ?? {}) as PgError;
  const msg = e.message ?? "";
  if (msg.includes("antecedência")) return "Tens de marcar com pelo menos 24 horas de antecedência.";
  if (msg.includes("Explica o motivo")) return "Explica o motivo (pelo menos 5 caracteres).";
  if (e.code === "23505" && e.constraint?.includes("ausencias")) return "Esse dia já está marcado.";
  if (msg.includes("rate_limited")) return "Estás a enviar mensagens depressa demais. Aguarda um momento.";
  if (e.code === "23505") return "Já existe um registo igual.";
  if (e.code === "23503") return "Está a ser usado noutro sítio e não pode ser apagado.";
  if (e.code === "23514") return "Dados inválidos.";
  console.error("[action]", err);
  return "Ocorreu um erro. Nada foi guardado.";
}

/** Envolve uma server action: devolve { ok, data } ou { ok:false, error } (os erros não "rebentam" no browser). */
export async function run<T>(fn: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (err) {
    return { ok: false, error: errorMessage(err) };
  }
}

export async function audit(actorId: string, action: string, entity: string, entityId: string | null, summary = "") {
  await query(`insert into audit_log (actor_id, action, entity, entity_id, summary) values ($1,$2,$3,$4,$5)`, [
    actorId, action, entity, entityId, summary,
  ]);
}
