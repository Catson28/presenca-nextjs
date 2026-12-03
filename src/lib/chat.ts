"use client";

import { useQuery } from "@tanstack/react-query";
import { abrirConversa, getConversas, type Conversation } from "@/actions/chat";

export type { ChatMessage, Conversation } from "@/actions/chat";

export const MAX_MESSAGE_LENGTH = 2000;
export const CONVERSAS_KEY = ["chat-conversas"] as const;
/** De quanto em quanto tempo o browser procura mensagens novas. */
export const POLL_MS = 4000;

/** Devolve a conversa de um membro com o gerente, criando-a se ainda não existir. */
export async function getOrCreateConversation(memberId: string): Promise<Conversation> {
  const r = await abrirConversa(memberId);
  if (!r.ok) throw new Error(r.error);
  return r.data;
}

/** Conversas visíveis (gerente: todas; membro: a sua), actualizadas a cada poucos segundos. */
export function useConversas() {
  return useQuery({
    queryKey: CONVERSAS_KEY,
    queryFn: async (): Promise<Conversation[]> => {
      const r = await getConversas();
      if (!r.ok) throw new Error(r.error);
      return r.data;
    },
    refetchInterval: POLL_MS * 3,
    refetchOnWindowFocus: true,
  });
}

/** Mensagens por ler para o utilizador atual (gerente: soma de todas; membro: a sua conversa). */
export function totalPorLer(conversas: Conversation[] | undefined, souGerente: boolean): number {
  return (conversas ?? []).reduce((n, c) => n + (souGerente ? c.gerente_unread : c.member_unread), 0);
}
