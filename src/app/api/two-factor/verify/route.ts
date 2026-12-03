import { NextResponse } from "next/server";
import { jsonError, requireSession } from "@/lib/api";
import { verifyTwoFactorCode } from "@/lib/two-factor";
import { VerifyCodeSchema } from "@/schemas";

/** Valida o código. Em caso de sucesso: verifica a sessão, activa ou desactiva o 2FA. */
export async function POST(request: Request) {
  const auth = await requireSession(request, { csrf: true });
  if ("response" in auth) return auth.response;
  const parsed = VerifyCodeSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "O código tem 6 dígitos.");
  return NextResponse.json(await verifyTwoFactorCode(auth.session, parsed.data.purpose, parsed.data.code));
}
