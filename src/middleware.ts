import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";
import { isPrivateRoute } from "@/routes";

/**
 * Middleware leve: não acede à base de dados nem precisa de variáveis de ambiente
 * (por isso não volta a dar MIDDLEWARE_INVOCATION_FAILED).
 * A app vive em "/": sem sessão o servidor mostra o ecrã de entrada. A sessão real, o 2FA e
 * as funções são verificados no servidor (src/app/page.tsx e server actions).
 */
export function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  if (isPrivateRoute(pathname) && !getSessionCookie(request)) {
    const login = request.nextUrl.clone();
    login.pathname = "/";
    login.search = "";
    return NextResponse.redirect(login);
  }

  // Os layouts do servidor usam x-pathname para voltar à mesma página depois do 2FA.
  const headers = new Headers(request.headers);
  headers.set("x-pathname", pathname + search);
  return NextResponse.next({ request: { headers } });
}

export const config = {
  // Ignora a API do Better Auth, ficheiros estáticos e imagens.
  matcher: ["/((?!api/auth|_next/static|_next/image|favicon.ico|robots.txt|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
