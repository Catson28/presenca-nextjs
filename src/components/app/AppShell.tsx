"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { getSupabase } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { LogOut } from "lucide-react";
import { clearSecurityCache } from "@/lib/auth-flow";
import { totalPorLer, useChatRealtime, useConversas } from "@/lib/chat";
import { FUNCOES } from "./funcoes";
import { useDados } from "./shared";
import { Criador } from "./Criador";
import { Gerente } from "./Gerente";
import { Mensagens } from "./Mensagens";
import { Conta } from "./Conta";

type Vista = "painel" | "mensagens" | "conta";
const ABAS: { id: Vista; label: string }[] = [
  { id: "painel", label: "Painel" },
  { id: "mensagens", label: "Mensagens" },
  { id: "conta", label: "Conta" },
];

export function AppShell({ userId, email }: { userId: string; email: string }) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const { data, isLoading, error } = useDados();
  const [vista, setVista] = useState<Vista>("painel");
  // Hooks antes de qualquer retorno antecipado: ligação em tempo real + contador de não lidas.
  useChatRealtime();
  const { data: conversas } = useConversas();

  if (isLoading) return <div className="min-h-screen grid place-items-center text-muted-foreground">A carregar…</div>;
  if (error || !data) return <div className="p-8 text-destructive">Não foi possível carregar os dados.</div>;
  const eu = data.pessoas.find((p) => p.id === userId);
  const souGerente = eu?.funcao === "gerente";
  const porLer = totalPorLer(conversas, souGerente);

  async function sair() {
    await getSupabase().auth.signOut();
    clearSecurityCache();
    queryClient.clear(); // não deixa dados da conta anterior em memória
    router.refresh();
  }

  return (
    <div className="min-h-screen">
      <header className="bg-sidebar text-sidebar-foreground">
        <div className="mx-auto max-w-6xl px-5 py-4 flex items-center justify-between gap-4">
          <div className="font-display text-xl font-bold">Presença<span className="text-sidebar-primary">.</span></div>
          <nav className="flex items-center gap-1 text-sm" aria-label="Secções">
            {ABAS.map((a) => (
              <Button
                key={a.id}
                size="sm"
                variant="ghost"
                aria-current={vista === a.id ? "page" : undefined}
                className={`hover:bg-sidebar-accent hover:text-sidebar-foreground ${vista === a.id ? "bg-sidebar-accent" : "opacity-70"}`}
                onClick={() => setVista(a.id)}
              >
                {a.label}
                {a.id === "mensagens" && porLer > 0 && (
                  <span className="ml-1 rounded-full bg-sidebar-primary px-1.5 text-[0.7rem] text-sidebar-primary-foreground" aria-label={`${porLer} por ler`}>
                    {porLer}
                  </span>
                )}
              </Button>
            ))}
          </nav>
          <div className="flex items-center gap-3 text-sm">
            <span className="hidden lg:inline">{eu?.nome} · <span className="opacity-60">{FUNCOES[eu?.funcao ?? ""]}</span></span>
            <Button size="sm" variant="ghost" className="hover:bg-sidebar-accent hover:text-sidebar-foreground" onClick={() => void sair()} aria-label="Sair">
              <LogOut className="size-4" />
            </Button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-5 py-8">
        {vista === "painel" && (souGerente ? <Gerente dados={data} /> : <Criador dados={data} userId={userId} />)}
        {vista === "mensagens" && <Mensagens userId={userId} souGerente={souGerente} dados={data} />}
        {vista === "conta" && <Conta userId={userId} email={email} nome={eu?.nome ?? ""} />}
      </main>
    </div>
  );
}
