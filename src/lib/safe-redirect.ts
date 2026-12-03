/**
 * Aceita apenas caminhos internos ("/chat", "/admin/messages?c=1").
 * Bloqueia URLs absolutas, "//host" e "/\host" (open redirect).
 */
export function safeRedirect(path: string | null | undefined): string | null {
  if (!path || typeof path !== "string") return null;
  if (!path.startsWith("/")) return null;
  if (path.startsWith("//") || path.startsWith("/\\")) return null;
  if (/[\u0000-\u001f]/.test(path)) return null;
  return path;
}
