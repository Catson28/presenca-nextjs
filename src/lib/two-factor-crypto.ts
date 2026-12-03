// Utilitários criptográficos do 2FA por email. Só usa Web Crypto (funciona em
// Node 20+, Cloudflare Workers e browsers), por isso é fácil de testar.

/** Código de 6 dígitos uniformemente distribuído (sem viés de módulo). */
export function generateCode(random: (buf: Uint32Array) => void = (b) => { crypto.getRandomValues(b); }): string {
  const RANGE = 900_000; // 100000..999999
  const LIMIT = 0x1_0000_0000 - (0x1_0000_0000 % RANGE);
  const buf = new Uint32Array(1);
  let n: number;
  do {
    random(buf);
    n = buf[0] ?? LIMIT; // se faltar valor, repete
  } while (n >= LIMIT);
  return String(100_000 + (n % RANGE));
}

/** HMAC-SHA256 do código, ligado ao utilizador, sessão e finalidade. */
export async function hashCode(
  secret: string,
  code: string,
  userId: string,
  sessionId: string,
  purpose: string,
): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(`${userId}:${sessionId}:${purpose}:${code}`));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Comparação em tempo constante para strings do mesmo comprimento. */
export function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
