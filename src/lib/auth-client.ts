"use client";

import { createAuthClient } from "better-auth/react";
import { inferAdditionalFields } from "better-auth/client/plugins";

/** Cliente do Better Auth no browser. Usa o mesmo domínio (/api/auth). */
export const authClient = createAuthClient({
  // A função escolhida no registo (o servidor valida e nunca aceita "gerente").
  plugins: [inferAdditionalFields({ user: { funcao: { type: "string", required: false } } })],
});
