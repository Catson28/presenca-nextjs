import "server-only";

import { createClient } from "@supabase/supabase-js";
import { supabaseEnv, supabaseFetch } from "./env";
import type { Database } from "./types";

/**
 * Leitura pública, sem sessão (papel `anon`). As regras RLS só mostram conteúdo
 * publicado, por isso nada do backoffice (rascunhos, arquivados) sai por aqui.
 */
export function createSupabasePublic() {
  const { url, key } = supabaseEnv();
  return createClient<Database>(url, key, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
    global: { fetch: supabaseFetch(key) },
  });
}
