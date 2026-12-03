import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseEnv, supabaseFetch } from "@/lib/supabase/env";
import { isPrivateRoute } from "@/routes";

/**
 * 1) Renova a sessão do Supabase (cookies) em cada pedido.
 * 2) Quem não tem sessão e abre uma área privada vai para /login?redirect=…
 * O 2FA e os papéis são verificados nos layouts do servidor e, sobretudo, na base de dados.
 */
export async function middleware(request: NextRequest) {
  // Os layouts do servidor usam x-pathname para voltar à mesma página depois do 2FA.
  const forward = () => {
    const headers = new Headers(request.headers);
    headers.set("x-pathname", request.nextUrl.pathname + request.nextUrl.search);
    return NextResponse.next({ request: { headers } });
  };
  let response = forward();
  const { url, key } = supabaseEnv();

  const supabase = createServerClient(url, key, {
    global: { fetch: supabaseFetch(key) },
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (toSet) => {
        // Sessão renovada: o pedido (para o servidor) e a resposta (para o browser) levam os cookies novos.
        toSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = forward();
        toSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  // Não pôr código entre createServerClient e getClaims (recomendação do Supabase).
  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims?.sub);

  const { pathname, search } = request.nextUrl;
  if (!signedIn && isPrivateRoute(pathname)) {
    const login = request.nextUrl.clone();
    login.pathname = "/login";
    login.search = `?redirect=${encodeURIComponent(pathname + search)}`;
    const redirect = NextResponse.redirect(login);
    response.cookies.getAll().forEach((c) => redirect.cookies.set(c));
    return redirect;
  }

  return response;
}

export const config = {
  // Ignora ficheiros estáticos e imagens.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|robots.txt|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
