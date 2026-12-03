import "server-only";

import { cache } from "react";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";

export type Role = "gerente" | "designer" | "conteudo" | "video" | "lives";

export type SecurityState = {
  fullName: string;
  twoFactorEnabled: boolean;
  /** true quando a conta tem 2FA mas esta sessão ainda não introduziu o código */
  needsTwoFactor: boolean;
  roles: Role[];
};

export type SessionUser = { userId: string; sessionId: string; email: string; name: string };

/** Utilizador da sessão actual (validada pelo Better Auth na base de dados), ou null. Uma leitura por pedido. */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const res = await auth.api.getSession({ headers: await headers() });
  if (!res?.user || !res.session) return null;
  return { userId: res.user.id, sessionId: res.session.id, email: res.user.email, name: res.user.name };
});

/** Estado de segurança da sessão (2FA e função). */
export async function getSecurityState(user: SessionUser): Promise<SecurityState> {
  const [profile, roles, verified] = await Promise.all([
    queryOne<{ two_factor_enabled: boolean }>(`select two_factor_enabled from profiles where user_id = $1`, [user.userId]),
    query<{ role: Role }>(`select role from user_roles where user_id = $1`, [user.userId]),
    queryOne<{ ok: boolean }>(
      `select true as ok from verified_sessions where session_id = $1 and user_id = $2 and expires_at > now()`,
      [user.sessionId, user.userId],
    ),
  ]);
  const twoFactorEnabled = profile?.two_factor_enabled ?? false;
  return {
    fullName: user.name ?? "",
    twoFactorEnabled,
    needsTwoFactor: twoFactorEnabled && !verified,
    roles: roles.map((r) => r.role),
  };
}

/** Sessão + segurança, uma vez por pedido. */
export const getAppSession = cache(async () => {
  const session = await getSessionUser();
  if (!session) return null;
  return { ...session, security: await getSecurityState(session) };
});
