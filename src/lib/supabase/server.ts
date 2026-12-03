import "server-only";

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { supabaseEnv, supabaseFetch } from "./env";
import type { Database } from "./types";

/**
 * Cliente com a sessão do utilizador (cookies). Para Server Components, rotas /api
 * e Server Actions. As regras RLS aplicam-se como se fosse o próprio utilizador.
 */
export async function createSupabaseServer() {
  const cookieStore = await cookies();
  const { url, key } = supabaseEnv();
  return createServerClient<Database>(url, key, {
    global: { fetch: supabaseFetch(key) },
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (toSet) => {
        try {
          toSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Chamado num Server Component (cookies só de leitura): o middleware renova a sessão.
        }
      },
    },
  });
}
