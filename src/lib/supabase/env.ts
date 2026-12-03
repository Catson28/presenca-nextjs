// Configuração pública do Supabase (URL + chave publishable/anon). Segura no browser:
// o que cada pessoa pode ler ou escrever é decidido pelas regras RLS da base de dados.

export function supabaseEnv() {
  // Têm de ser lidas por extenso para o Next as embutir no código do browser.
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    const missing = [
      ...(!url ? ["NEXT_PUBLIC_SUPABASE_URL"] : []),
      ...(!key ? ["NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"] : []),
    ];
    throw new Error(`Variável(is) de ambiente em falta: ${missing.join(", ")}. Ver .env.example.`);
  }
  return { url, key };
}

/**
 * As chaves novas do Supabase (sb_publishable_…, sb_secret_…) não são JWT: vão no
 * cabeçalho `apikey` e não como "Bearer". As chaves antigas (JWT) funcionam na mesma.
 */
export function supabaseFetch(key: string): typeof fetch {
  const isNewKey = key.startsWith("sb_publishable_") || key.startsWith("sb_secret_");
  return (input, init) => {
    const headers = new Headers(typeof Request !== "undefined" && input instanceof Request ? input.headers : undefined);
    if (init?.headers) new Headers(init.headers).forEach((value, name) => headers.set(name, value));
    if (isNewKey && headers.get("Authorization") === `Bearer ${key}`) headers.delete("Authorization");
    headers.set("apikey", key);
    return fetch(input, { ...init, headers });
  };
}
