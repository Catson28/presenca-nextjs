// routes.ts (mesma convenção do projecto de referência)

/**
 * A app vive toda em "/": sem sessão mostra o ecrã de entrada, com 2FA pendente pede
 * o código, e só depois mostra o painel (decidido no servidor, em src/app/page.tsx).
 * Não há outras áreas privadas com endereço próprio.
 */
export const privateRoutePrefixes: string[] = [];

/** Páginas de autenticação fora da app. */
export const authRoutes = ["/reset", "/new-password", "/new-verification", "/error"];

export function isPrivateRoute(pathname: string) {
  return privateRoutePrefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}
