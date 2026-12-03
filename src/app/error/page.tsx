import type { Metadata } from "next";
import { AuthError } from "@/components/auth/auth-error";

export const metadata: Metadata = { title: "Erro de autenticação — Presença", robots: { index: false } };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function AuthErrorPage({ searchParams }: Props) {
  const { message } = await searchParams;
  return <AuthError message={typeof message === "string" ? message.slice(0, 300) : undefined} />;
}
