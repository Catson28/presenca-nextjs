"use client";

import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { ChatThread } from "@/components/chat/ChatThread";
import { CONVERSAS_KEY, getOrCreateConversation, useConversas, type Conversation } from "@/lib/chat";
import { FUNCOES } from "./funcoes";
import type { Dados } from "./shared";

type Props = { userId: string; souGerente: boolean; dados: Dados };

export function Mensagens({ userId, souGerente, dados }: Props) {
  return souGerente ? <CaixaGerente userId={userId} dados={dados} /> : <ConversaMembro userId={userId} />;
}

const quando = (iso: string) => {
  const d = new Date(iso);
  return new Date().toDateString() === d.toDateString()
    ? d.toLocaleTimeString("pt-PT", { hour: "2-digit", minute: "2-digit" })
    : d.toLocaleDateString("pt-PT", { day: "2-digit", month: "short" });
};

/** Membro da equipa: uma única conversa, com o gerente. */
function ConversaMembro({ userId }: { userId: string }) {
  const [conversa, setConversa] = useState<Conversation | null>(null);
  const [falhou, setFalhou] = useState(false);

  useEffect(() => {
    let ativo = true;
    getOrCreateConversation(userId)
      .then((c) => ativo && setConversa(c))
      .catch(() => ativo && setFalhou(true));
    return () => {
      ativo = false;
    };
  }, [userId]);

  return (
    <div className="mx-auto h-[calc(100dvh-11rem)] min-h-[420px] max-w-3xl">
      {falhou ? (
        <p className="py-20 text-center text-sm text-muted-foreground">Não foi possível abrir a conversa. Recarrega a página.</p>
      ) : !conversa ? (
        <p className="py-20 text-center text-sm text-muted-foreground">A abrir a conversa…</p>
      ) : (
        <ChatThread conversationId={conversa.id} meId={userId} peerName="Gerente" />
      )}
    </div>
  );
}

/** Gerente: lista toda a equipa e abre a conversa com qualquer pessoa. */
function CaixaGerente({ userId, dados }: { userId: string; dados: Dados }) {
  const qc = useQueryClient();
  const { data: conversas = [], isLoading, isError } = useConversas();
  const [sel, setSel] = useState<string | null>(null); // id do membro selecionado
  const [abrindo, setAbrindo] = useState(false);

  const equipa = dados.pessoas.filter((p) => p.funcao !== "gerente");
  const porMembro = new Map(conversas.map((c) => [c.member_id, c]));
  // com conversa primeiro (mais recentes no topo), depois os restantes por nome
  const itens = equipa
    .map((pessoa) => ({ pessoa, conv: porMembro.get(pessoa.id) }))
    .sort((a, b) => (b.conv?.last_message_at ?? "").localeCompare(a.conv?.last_message_at ?? "") || a.pessoa.nome.localeCompare(b.pessoa.nome));

  const selPessoa = equipa.find((p) => p.id === sel);
  const selConv = sel ? porMembro.get(sel) : undefined;

  async function abrir(memberId: string) {
    setSel(memberId);
    if (porMembro.has(memberId)) return;
    setAbrindo(true);
    try {
      await getOrCreateConversation(memberId);
      await qc.invalidateQueries({ queryKey: CONVERSAS_KEY });
    } catch {
      toast.error("Não foi possível abrir a conversa.");
      setSel(null);
    } finally {
      setAbrindo(false);
    }
  }

  return (
    <div className="grid h-[calc(100dvh-11rem)] min-h-[420px] gap-4 md:grid-cols-[18rem_1fr]">
      {/* Lista: no telemóvel esconde-se quando há uma conversa aberta */}
      <aside className={`${sel ? "hidden md:block" : "block"} overflow-y-auto rounded-xl border bg-card`}>
        {isLoading ? (
          <p className="p-4 text-sm text-muted-foreground">A carregar…</p>
        ) : isError ? (
          <p className="p-4 text-sm text-destructive">Não foi possível carregar as conversas.</p>
        ) : itens.length === 0 ? (
          <p className="p-4 text-sm text-muted-foreground">Ainda ninguém da equipa criou conta.</p>
        ) : (
          <ul className="divide-y">
            {itens.map(({ pessoa, conv }) => (
              <li key={pessoa.id}>
                <button
                  type="button"
                  onClick={() => void abrir(pessoa.id)}
                  className={`block w-full px-4 py-3 text-left transition-colors hover:bg-accent ${pessoa.id === sel ? "bg-accent" : ""}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-medium">{pessoa.nome}</span>
                    {conv && conv.last_message_preview && <span className="shrink-0 text-[0.7rem] text-muted-foreground">{quando(conv.last_message_at)}</span>}
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <span className="truncate text-xs text-muted-foreground">{conv?.last_message_preview || FUNCOES[pessoa.funcao] || "Sem mensagens"}</span>
                    {conv && conv.gerente_unread > 0 && (
                      <span className="shrink-0 rounded-full bg-primary px-1.5 text-[0.7rem] text-primary-foreground" aria-label={`${conv.gerente_unread} por ler`}>
                        {conv.gerente_unread}
                      </span>
                    )}
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}
      </aside>

      <section className={`${sel ? "block" : "hidden md:block"} min-h-0`}>
        {selPessoa ? (
          <div className="flex h-full flex-col gap-2">
            <button type="button" onClick={() => setSel(null)} className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground md:hidden">
              <ArrowLeft className="size-3" /> Toda a equipa
            </button>
            <div className="min-h-0 flex-1">
              {selConv ? (
                <ChatThread conversationId={selConv.id} meId={userId} peerName={`${selPessoa.nome} · ${FUNCOES[selPessoa.funcao] ?? ""}`} />
              ) : (
                <p className="py-20 text-center text-sm text-muted-foreground">{abrindo ? "A abrir a conversa…" : ""}</p>
              )}
            </div>
          </div>
        ) : (
          <div className="grid h-full place-items-center rounded-xl border border-dashed text-sm text-muted-foreground">
            Escolhe uma pessoa da equipa à esquerda.
          </div>
        )}
      </section>
    </div>
  );
}
