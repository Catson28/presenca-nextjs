import "server-only";

import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { sendEmail, twoFactorEmail } from "@/lib/mail";
import { generateCode, hashCode, timingSafeEqual } from "@/lib/two-factor-crypto";
import type { TwoFactorPurpose } from "@/schemas";

/**
 * 2FA por email. O Supabase autentica com email+senha e emite um JWT com `session_id`.
 * Se o utilizador tem 2FA activo, essa sessão só fica "verificada" depois de o código
 * enviado por email ser validado aqui (linha em `verified_sessions`). A base de dados
 * recusa acesso privilegiado a sessões não verificadas (session_ok() na migração 0001).
 */

const CODE_TTL_MS = 5 * 60 * 1000; // o código vale 5 minutos
const RESEND_COOLDOWN_S = 30; // intervalo mínimo entre envios
const MAX_ATTEMPTS = 5; // tentativas por código
const VERIFIED_TTL_MS = 24 * 60 * 60 * 1000; // sessão verificada vale 24 h

export type SendResult = { ok: true } | { ok: false; error: string; retryAfter?: number };
export type VerifyResult = { ok: true } | { ok: false; error: string };

type Ctx = { userId: string; sessionId?: string; email?: string };

function hmacSecret() {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) throw new Error("SUPABASE_SERVICE_ROLE_KEY em falta.");
  return secret;
}

export async function sendTwoFactorCode({ userId, sessionId, email }: Ctx, purpose: TwoFactorPurpose): Promise<SendResult> {
  if (!sessionId || !email) return { ok: false, error: "Sessão inválida. Volta a entrar." };
  const admin = getSupabaseAdmin();

  const { data: profile } = await admin.from("profiles").select("two_factor_enabled").eq("id", userId).maybeSingle();
  const enabled = profile?.two_factor_enabled ?? false;
  if (purpose === "enable" && enabled) return { ok: false, error: "A verificação em dois passos já está ativa." };
  if (purpose !== "enable" && !enabled) return { ok: false, error: "A verificação em dois passos não está ativa." };

  const { data: existing } = await admin
    .from("two_factor_codes")
    .select("created_at")
    .eq("user_id", userId)
    .eq("session_id", sessionId)
    .eq("purpose", purpose)
    .maybeSingle();
  if (existing) {
    const age = (Date.now() - new Date(existing.created_at).getTime()) / 1000;
    if (age < RESEND_COOLDOWN_S) {
      const retryAfter = Math.ceil(RESEND_COOLDOWN_S - age);
      return { ok: false, error: `Aguarda ${retryAfter}s antes de pedir outro código.`, retryAfter };
    }
  }

  const code = generateCode();
  const now = Date.now();
  const { error: upsertError } = await admin.from("two_factor_codes").upsert(
    {
      user_id: userId,
      session_id: sessionId,
      purpose,
      code_hash: await hashCode(hmacSecret(), code, userId, sessionId, purpose),
      attempts: 0,
      expires_at: new Date(now + CODE_TTL_MS).toISOString(),
      created_at: new Date(now).toISOString(),
    },
    { onConflict: "user_id,session_id,purpose" },
  );
  if (upsertError) throw new Error(upsertError.message);

  try {
    await sendEmail({ to: email, ...twoFactorEmail(code, purpose) });
  } catch {
    await admin.from("two_factor_codes").delete().eq("user_id", userId).eq("session_id", sessionId).eq("purpose", purpose);
    return { ok: false, error: "Não foi possível enviar o email agora. Tenta novamente dentro de instantes." };
  }

  // limpeza oportunista de linhas expiradas
  const iso = new Date().toISOString();
  await admin.from("two_factor_codes").delete().lt("expires_at", iso);
  await admin.from("verified_sessions").delete().lt("expires_at", iso);
  return { ok: true };
}

export async function verifyTwoFactorCode({ userId, sessionId }: Ctx, purpose: TwoFactorPurpose, code: string): Promise<VerifyResult> {
  if (!sessionId) return { ok: false, error: "Sessão inválida. Volta a entrar." };
  const admin = getSupabaseAdmin();

  const { data: row } = await admin
    .from("two_factor_codes")
    .select("*")
    .eq("user_id", userId)
    .eq("session_id", sessionId)
    .eq("purpose", purpose)
    .maybeSingle();
  if (!row) return { ok: false, error: "Pede um novo código." };

  if (new Date(row.expires_at).getTime() < Date.now()) {
    await admin.from("two_factor_codes").delete().eq("id", row.id);
    return { ok: false, error: "O código expirou. Pede um novo." };
  }
  if (row.attempts >= MAX_ATTEMPTS) {
    await admin.from("two_factor_codes").delete().eq("id", row.id);
    return { ok: false, error: "Demasiadas tentativas. Pede um novo código." };
  }

  // Compare-and-swap: pedidos paralelos não conseguem exceder o limite de tentativas.
  const { data: bumped } = await admin
    .from("two_factor_codes")
    .update({ attempts: row.attempts + 1 })
    .eq("id", row.id)
    .eq("attempts", row.attempts)
    .select("id");
  if (!bumped || bumped.length === 0) return { ok: false, error: "Pedido simultâneo detetado. Tenta novamente." };

  const expected = await hashCode(hmacSecret(), code, userId, sessionId, purpose);
  if (!timingSafeEqual(expected, row.code_hash)) {
    const left = MAX_ATTEMPTS - (row.attempts + 1);
    return { ok: false, error: left > 0 ? `Código incorreto. Restam ${left} tentativa(s).` : "Demasiadas tentativas. Pede um novo código." };
  }

  await admin.from("two_factor_codes").delete().eq("id", row.id);

  if (purpose === "enable") {
    await admin.from("profiles").update({ two_factor_enabled: true }).eq("id", userId);
  }
  if (purpose === "disable") {
    await admin.from("profiles").update({ two_factor_enabled: false }).eq("id", userId);
    await admin.from("verified_sessions").delete().eq("user_id", userId);
  } else {
    // login/enable: esta sessão passa a estar verificada (evita ficar bloqueado ao ativar)
    const { error } = await admin.from("verified_sessions").upsert(
      { session_id: sessionId, user_id: userId, expires_at: new Date(Date.now() + VERIFIED_TTL_MS).toISOString() },
      { onConflict: "session_id" },
    );
    if (error) throw new Error(error.message);
  }
  return { ok: true };
}
