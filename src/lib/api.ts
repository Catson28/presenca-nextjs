import "server-only";

import { NextResponse } from "next/server";
import { getSessionUser } from "@/data/security";

/** Rejeita pedidos POST vindos de outro site (CSRF): o Origin tem de ser este domínio. */
export function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export const jsonError = (status: number, error: string) => NextResponse.json({ ok: false, error }, { status });

/** Sessão obrigatória para as rotas /api privadas. */
export async function requireSession(request: Request, opts: { csrf: boolean }) {
  if (opts.csrf && !sameOrigin(request)) return { response: jsonError(403, "Pedido recusado.") } as const;
  const session = await getSessionUser();
  if (!session) return { response: jsonError(401, "Sessão expirada. Volta a entrar.") } as const;
  return { session } as const;
}
