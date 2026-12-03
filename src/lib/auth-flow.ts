"use client";

import type { TwoFactorPurpose } from "@/schemas";

export type SecurityState = {
  fullName: string;
  twoFactorEnabled: boolean;
  needsTwoFactor: boolean;
  roles: ("gerente" | "designer" | "conteudo" | "video" | "lives")[];
};
export type SendResult = { ok: true } | { ok: false; error: string; retryAfter?: number };
export type VerifyResult = { ok: true } | { ok: false; error: string };

async function api<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(path, {
    method: body === undefined ? "GET" : "POST",
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
    credentials: "same-origin",
  });
  const data = (await res.json().catch(() => null)) as T | { ok: false; error: string } | null;
  if (!data) throw new Error(`HTTP ${res.status}`);
  if (!res.ok && res.status !== 400) throw new Error((data as { error?: string }).error ?? `HTTP ${res.status}`);
  return data as T;
}

// Pequena cache para não chamar o servidor sem necessidade.
const TTL_MS = 20_000;
let cache: { at: number; value: SecurityState } | null = null;

export async function loadSecurityState(force = false): Promise<SecurityState> {
  if (!force && cache && Date.now() - cache.at < TTL_MS) return cache.value;
  const value = await api<SecurityState>("/api/security");
  cache = { at: Date.now(), value };
  return value;
}

export function clearSecurityCache() {
  cache = null;
}

export const sendTwoFactorCode = (purpose: TwoFactorPurpose) => api<SendResult>("/api/two-factor/send", { purpose });
export const verifyTwoFactorCode = (purpose: TwoFactorPurpose, code: string) =>
  api<VerifyResult>("/api/two-factor/verify", { purpose, code });

/** Traduz erros do Better Auth para português. */
export function authErrorMessage(err: unknown): string {
  const e = (err ?? {}) as { code?: string; message?: string; status?: number };
  const code = (e.code ?? "").toUpperCase();
  const m = (e.message ?? String(err ?? "")).toLowerCase();
  if (code === "INVALID_EMAIL_OR_PASSWORD" || m.includes("invalid email or password")) return "Email ou palavra-passe errados.";
  if (code === "EMAIL_NOT_VERIFIED") return "Confirma primeiro o teu email. Enviámos-te um novo link.";
  if (code.startsWith("USER_ALREADY_EXISTS")) return "Já existe uma conta com este email.";
  if (code === "PASSWORD_TOO_SHORT") return "A palavra-passe é demasiado fraca. Usa pelo menos 8 caracteres.";
  if (code === "PASSWORD_TOO_LONG") return "A palavra-passe é demasiado longa.";
  if (code === "INVALID_EMAIL") return "Email inválido.";
  if (code === "INVALID_TOKEN" || code === "TOKEN_EXPIRED") return "Este link expirou ou já foi usado. Pede um novo.";
  if (e.status === 429 || m.includes("too many")) return "Demasiados pedidos. Espera um pouco e tenta de novo.";
  if (m.includes("network") || m.includes("failed to fetch")) return "Sem ligação. Verifica a tua internet.";
  return "Ocorreu um erro. Tenta novamente.";
}

/** Lê erros que o Better Auth põe na query (?error=INVALID_TOKEN, ?error=token_expired…). */
export function readAuthUrlError(): string | null {
  if (typeof window === "undefined") return null;
  const code = new URLSearchParams(window.location.search).get("error");
  if (!code) return null;
  const c = code.toLowerCase();
  if (c === "invalid_token" || c === "token_expired") return "Este link expirou ou já foi usado. Pede um novo.";
  if (c === "user_not_found") return "Esta conta já não existe.";
  return "Não foi possível concluir a operação.";
}
