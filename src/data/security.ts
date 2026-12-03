import "server-only";

import { cache } from "react";
import { createSupabaseServer } from "@/lib/supabase/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import type { Database } from "@/lib/supabase/types";

export type Role = Database["public"]["Enums"]["app_role"];

export type SecurityState = {
  fullName: string;
  twoFactorEnabled: boolean;
  /** true quando a conta tem 2FA mas esta sessão ainda não introduziu o código */
  needsTwoFactor: boolean;
  roles: Role[];
};

type SessionClaims = { sub: string; session_id?: string; email?: string };

/** Utilizador da sessão actual (JWT verificado pelo Supabase), ou null. Uma leitura por pedido. */
export const getSessionUser = cache(async () => {
  const supabase = await createSupabaseServer();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims?.sub) return null;
  const claims = data.claims as unknown as SessionClaims;
  return { supabase, userId: claims.sub, sessionId: claims.session_id, email: claims.email };
});

/**
 * Estado de segurança da sessão. O perfil e as funções lêem-se com o cliente de serviço
 * (o userId já vem do JWT verificado): as políticas "exige 2fa" bloqueiam estas tabelas
 * a sessões que ainda não validaram o código. session_ok() corre com a sessão do utilizador,
 * porque depende do session_id do próprio JWT.
 */
export async function getSecurityState(session: NonNullable<Awaited<ReturnType<typeof getSessionUser>>>): Promise<SecurityState> {
  const admin = getSupabaseAdmin();
  const [profile, roles, ok] = await Promise.all([
    admin.from("profiles").select("full_name, two_factor_enabled").eq("id", session.userId).maybeSingle(),
    admin.from("user_roles").select("role").eq("user_id", session.userId),
    session.supabase.rpc("session_ok", { _user_id: session.userId }),
  ]);
  if (ok.error) throw new Error(ok.error.message);
  if (profile.error) throw new Error(profile.error.message);
  const twoFactorEnabled = profile.data?.two_factor_enabled ?? false;
  return {
    fullName: profile.data?.full_name ?? "",
    twoFactorEnabled,
    needsTwoFactor: twoFactorEnabled && ok.data !== true,
    roles: (roles.data ?? []).map((r) => r.role),
  };
}
