import "server-only";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { supabaseEnv, supabaseFetch } from "./env";
import type { Database } from "./types";

let admin: SupabaseClient<Database> | undefined;

/**
 * Cliente com a service role: IGNORA as regras RLS. Só para operações de confiança
 * no servidor (2FA). `server-only` impede que este ficheiro chegue ao browser.
 */
export function getSupabaseAdmin(): SupabaseClient<Database> {
  if (admin) return admin;
  const { url } = supabaseEnv();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey) throw new Error("SUPABASE_SERVICE_ROLE_KEY em falta. Ver .env.example.");
  admin = createClient<Database>(url, serviceKey, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
    global: { fetch: supabaseFetch(serviceKey) },
  });
  return admin;
}
