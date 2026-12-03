import type { Metadata } from "next";
import { getSecurityState, getSessionUser } from "@/data/security";
import { AuthScreen } from "@/components/app/AuthScreen";
import { TwoFactorScreen } from "@/components/app/TwoFactorScreen";
import { AppShell } from "@/components/app/AppShell";

// Depende da sessão de quem pede: nunca em cache.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Presença — Metas e publicações da equipa",
  description: "Cada publicação com o seu link, metas por post, dia, semana, mês ou ano, e o gerente acompanha tudo.",
  openGraph: {
    title: "Presença — Metas e publicações da equipa",
    description: "Registo de publicações com link e acompanhamento de metas da equipa de conteúdo.",
  },
};

/**
 * A app inteira vive aqui. O servidor decide o que mostrar:
 *  - sem sessão                  -> ecrã de entrada / criar conta
 *  - conta com 2FA, sem código   -> pedir o código
 *  - caso contrário              -> painel (gerente ou membro da equipa)
 * Mesmo que alguém contorne isto, a base de dados recusa sessões sem 2FA validado ("exige 2fa").
 */
export default async function Home() {
  const session = await getSessionUser();
  if (!session) return <AuthScreen />;

  const security = await getSecurityState(session);
  if (security.needsTwoFactor) return <TwoFactorScreen />;

  return <AppShell key={session.userId} userId={session.userId} email={session.email ?? ""} />;
}
