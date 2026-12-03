import { NextResponse } from "next/server";
import { jsonError, requireSession } from "@/lib/api";
import { sendTwoFactorCode } from "@/lib/two-factor";
import { SendCodeSchema } from "@/schemas";

/** Gera um código de 6 dígitos e envia-o para o email da conta. */
export async function POST(request: Request) {
  const auth = await requireSession(request, { csrf: true });
  if ("response" in auth) return auth.response;
  const parsed = SendCodeSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Pedido inválido.");
  return NextResponse.json(await sendTwoFactorCode(auth.session, parsed.data.purpose));
}
