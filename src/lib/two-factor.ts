import "server-only";

import { query, queryOne } from "@/lib/db";
import { sendEmail, twoFactorEmail } from "@/lib/mail";
import { generateCode, hashCode, timingSafeEqual } from "@/lib/two-factor-crypto";
import type { TwoFactorPurpose } from "@/schemas";

/**
 * 2FA por email. O Better Auth autentica com email+senha e cria uma sessão (session.id).
 * Se o utilizador tem 2FA activo, essa sessão só fica "verificada" depois de o código
 * enviado por email ser validado aqui (linha em `verified_sessions`). O servidor recusa
 * acesso privado a sessões não verificadas (src/lib/guards.ts e layout privado).
 */

const CODE_TTL_MS = 5 * 60 * 1000; // o código vale 5 minutos
const RESEND_COOLDOWN_S = 30; // intervalo mínimo entre envios
const MAX_ATTEMPTS = 5; // tentativas por código
const VERIFIED_TTL_MS = 24 * 60 * 60 * 1000; // sessão verificada vale 24 h

export type SendResult = { ok: true } | { ok: false; error: string; retryAfter?: number };
export type VerifyResult = { ok: true } | { ok: false; error: string };

type Ctx = { userId: string; sessionId?: string; email?: string };

function hmacSecret() {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret) throw new Error("BETTER_AUTH_SECRET em falta.");
  return secret;
}

async function isEnabled(userId: string) {
  const p = await queryOne<{ two_factor_enabled: boolean }>(`select two_factor_enabled from profiles where user_id = $1`, [userId]);
  return p?.two_factor_enabled ?? false;
}

export async function sendTwoFactorCode({ userId, sessionId, email }: Ctx, purpose: TwoFactorPurpose): Promise<SendResult> {
  if (!sessionId || !email) return { ok: false, error: "Sessão inválida. Volta a entrar." };

  const enabled = await isEnabled(userId);
  if (purpose === "enable" && enabled) return { ok: false, error: "A verificação em dois passos já está activa." };
  if (purpose !== "enable" && !enabled) return { ok: false, error: "A verificação em dois passos não está activa." };

  const existing = await queryOne<{ created_at: Date }>(
    `select created_at from two_factor_codes where user_id = $1 and session_id = $2 and purpose = $3`,
    [userId, sessionId, purpose],
  );
  if (existing) {
    const age = (Date.now() - new Date(existing.created_at).getTime()) / 1000;
    if (age < RESEND_COOLDOWN_S) {
      const retryAfter = Math.ceil(RESEND_COOLDOWN_S - age);
      return { ok: false, error: `Aguarda ${retryAfter}s antes de pedir outro código.`, retryAfter };
    }
  }

  const code = generateCode();
  const now = Date.now();
  await query(
    `insert into two_factor_codes (user_id, session_id, purpose, code_hash, attempts, expires_at, created_at)
     values ($1, $2, $3, $4, 0, $5, $6)
     on conflict (user_id, session_id, purpose) do update
       set code_hash = excluded.code_hash, attempts = 0, expires_at = excluded.expires_at, created_at = excluded.created_at`,
    [userId, sessionId, purpose, await hashCode(hmacSecret(), code, userId, sessionId, purpose), new Date(now + CODE_TTL_MS), new Date(now)],
  );

  try {
    await sendEmail({ to: email, ...twoFactorEmail(code, purpose) });
  } catch {
    await query(`delete from two_factor_codes where user_id = $1 and session_id = $2 and purpose = $3`, [userId, sessionId, purpose]);
    return { ok: false, error: "Não foi possível enviar o email agora. Tenta novamente dentro de instantes." };
  }

  // limpeza oportunista de linhas expiradas
  await query(`delete from two_factor_codes where expires_at < now()`);
  await query(`delete from verified_sessions where expires_at < now()`);
  return { ok: true };
}

type CodeRow = { id: string; code_hash: string; attempts: number; expires_at: Date };

export async function verifyTwoFactorCode({ userId, sessionId }: Ctx, purpose: TwoFactorPurpose, code: string): Promise<VerifyResult> {
  if (!sessionId) return { ok: false, error: "Sessão inválida. Volta a entrar." };

  const row = await queryOne<CodeRow>(
    `select id, code_hash, attempts, expires_at from two_factor_codes where user_id = $1 and session_id = $2 and purpose = $3`,
    [userId, sessionId, purpose],
  );
  if (!row) return { ok: false, error: "Pede um novo código." };

  if (new Date(row.expires_at).getTime() < Date.now()) {
    await query(`delete from two_factor_codes where id = $1`, [row.id]);
    return { ok: false, error: "O código expirou. Pede um novo." };
  }
  if (row.attempts >= MAX_ATTEMPTS) {
    await query(`delete from two_factor_codes where id = $1`, [row.id]);
    return { ok: false, error: "Demasiadas tentativas. Pede um novo código." };
  }

  // Compare-and-swap: pedidos paralelos não conseguem exceder o limite de tentativas.
  const bumped = await query(`update two_factor_codes set attempts = attempts + 1 where id = $1 and attempts = $2 returning id`, [
    row.id,
    row.attempts,
  ]);
  if (bumped.length === 0) return { ok: false, error: "Pedido simultâneo detectado. Tenta novamente." };

  const expected = await hashCode(hmacSecret(), code, userId, sessionId, purpose);
  if (!timingSafeEqual(expected, row.code_hash)) {
    const left = MAX_ATTEMPTS - (row.attempts + 1);
    return { ok: false, error: left > 0 ? `Código incorrecto. Restam ${left} tentativa(s).` : "Demasiadas tentativas. Pede um novo código." };
  }

  await query(`delete from two_factor_codes where id = $1`, [row.id]);

  if (purpose === "enable") {
    await query(`insert into profiles (user_id, two_factor_enabled) values ($1, true)
                 on conflict (user_id) do update set two_factor_enabled = true`, [userId]);
  }
  if (purpose === "disable") {
    await query(`update profiles set two_factor_enabled = false where user_id = $1`, [userId]);
    await query(`delete from verified_sessions where user_id = $1`, [userId]);
  } else {
    // login/enable: esta sessão passa a estar verificada (evita ficar bloqueado ao activar)
    await query(
      `insert into verified_sessions (session_id, user_id, expires_at) values ($1, $2, $3)
       on conflict (session_id) do update set expires_at = excluded.expires_at, verified_at = now()`,
      [sessionId, userId, new Date(Date.now() + VERIFIED_TTL_MS)],
    );
  }
  return { ok: true };
}
