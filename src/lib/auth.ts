import "server-only";

import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { getAuthPool, query } from "@/lib/db";
import { linkEmail, sendEmail } from "@/lib/mail";

const FUNCOES_EQUIPA = ["designer", "conteudo", "video", "lives"];

/**
 * Better Auth com Postgres do Neon. Email + palavra-passe, confirmação de email obrigatória,
 * recuperação de senha por email (Resend). O 2FA por código no email é nosso
 * (src/lib/two-factor.ts), ligado ao id da sessão do Better Auth.
 */
export const auth = betterAuth({
  appName: "Presença",
  database: getAuthPool(),
  secret: process.env.BETTER_AUTH_SECRET,
  baseURL: process.env.BETTER_AUTH_URL,
  trustedOrigins: process.env.BETTER_AUTH_TRUSTED_ORIGINS?.split(",").map((s) => s.trim()).filter(Boolean),

  user: {
    // Função escolhida no registo (designer, conteudo, video, lives). Nunca "gerente".
    additionalFields: { funcao: { type: "string", required: false, input: true } },
  },

  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    requireEmailVerification: true,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, url }) => {
      await sendEmail({
        to: user.email,
        ...linkEmail({
          subject: "Definir uma nova palavra-passe",
          lead: "Recebemos um pedido para alterar a palavra-passe da tua conta.",
          button: "Definir nova palavra-passe",
          url,
          note: "O link expira em 1 hora. Se não foste tu, ignora este email.",
        }),
      });
    },
  },

  emailVerification: {
    sendOnSignUp: true,
    autoSignInAfterVerification: true,
    sendVerificationEmail: async ({ user, url }) => {
      await sendEmail({
        to: user.email,
        ...linkEmail({
          subject: "Confirma o teu email",
          lead: "Falta só um passo para ativares a tua conta na Presença.",
          button: "Confirmar email",
          url,
          note: "Se não criaste esta conta, ignora este email.",
        }),
      });
    },
  },

  session: {
    expiresIn: 60 * 60 * 24 * 7, // 7 dias
    updateAge: 60 * 60 * 24, // renova uma vez por dia
  },

  // Limite de pedidos guardado na base de dados (na Vercel a memória não é partilhada).
  rateLimit: { enabled: true, storage: "database", window: 60, max: 100 },

  databaseHooks: {
    user: {
      create: {
        after: async (user) => {
          await query(`insert into profiles (user_id) values ($1) on conflict (user_id) do nothing`, [user.id]);
          // O gerente é a conta com o email de GERENTE_EMAIL (só se ainda não existir gerente).
          const gerenteEmail = process.env.GERENTE_EMAIL?.trim().toLowerCase();
          const funcao = String((user as { funcao?: unknown }).funcao ?? "");
          let role = FUNCOES_EQUIPA.includes(funcao) ? funcao : "conteudo";
          if (gerenteEmail && user.email.toLowerCase() === gerenteEmail) {
            const existe = await query(`select 1 from user_roles where role = 'gerente'`);
            if (existe.length === 0) role = "gerente";
          }
          await query(`insert into user_roles (user_id, role) values ($1, $2) on conflict do nothing`, [user.id, role]);
        },
      },
    },
  },

  plugins: [nextCookies()],
});

export type AuthSession = typeof auth.$Infer.Session;
