"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseEnv, supabaseFetch } from "./env";
import type { Database } from "./types";

let client: SupabaseClient<Database> | undefined;

/**
 * Cliente do browser. A sessão fica em cookies (não em localStorage), por isso o
 * servidor Next (middleware, layouts, rotas /api) vê o mesmo utilizador.
 * Usado no backoffice e no chat: as regras RLS aplicam-se a cada pedido.
 */
export function getSupabase(): SupabaseClient<Database> {
  if (!client) {
    const { url, key } = supabaseEnv();
    client = createBrowserClient<Database>(url, key, { global: { fetch: supabaseFetch(key) } });
  }
  return client;
}
