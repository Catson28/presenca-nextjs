import { NextResponse } from "next/server";
import { getSecurityState } from "@/data/security";
import { requireSession } from "@/lib/api";

export const dynamic = "force-dynamic";

/** Estado de segurança da sessão actual (2FA pendente? papéis?). */
export async function GET(request: Request) {
  const auth = await requireSession(request, { csrf: false });
  if ("response" in auth) return auth.response;
  return NextResponse.json(await getSecurityState(auth.session), { headers: { "Cache-Control": "no-store" } });
}
