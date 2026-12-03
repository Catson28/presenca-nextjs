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

/** Traduz erros do Supabase Auth para português. */
export function authErrorMessage(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err ?? "");
  const m = msg.toLowerCase();
  if (m.includes("invalid login credentials")) return "Email ou palavra-passe errados.";
  if (m.includes("email not confirmed")) return "Confirma primeiro o teu email (vê a caixa de entrada).";
  if (m.includes("already registered") || m.includes("already been registered")) return "Já existe uma conta com este email.";
  if (m.includes("password should be at least") || m.includes("weak password")) return "A palavra-passe é demasiado fraca. Usa pelo menos 8 caracteres.";
  if (m.includes("rate limit") || m.includes("too many")) return "Demasiados pedidos. Espera um pouco e tenta de novo.";
  if (m.includes("same password") || m.includes("different from the old")) return "A nova palavra-passe tem de ser diferente da anterior.";
  if (m.includes("network") || m.includes("failed to fetch")) return "Sem ligação. Verifica a tua internet.";
  return "Ocorreu um erro. Tenta novamente.";
}

/** Lê erros que o Supabase põe no hash (#error=...&error_description=...) ou na query. */
export function readAuthUrlError(): string | null {
  if (typeof window === "undefined") return null;
  const raw = window.location.hash.replace(/^#/, "") || window.location.search.replace(/^\?/, "");
  const params = new URLSearchParams(raw);
  const code = params.get("error_code") ?? params.get("error");
  if (!code) return null;
  if (code === "otp_expired") return "Este link expirou ou já foi usado. Pede um novo.";
  if (code === "access_denied") return "Acesso negado ou link inválido. Pede um novo.";
  return params.get("error_description")?.replace(/\+/g, " ") ?? "Não foi possível concluir a operação.";
}
