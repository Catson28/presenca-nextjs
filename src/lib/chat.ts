"use client";

import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getSupabase } from "@/lib/supabase/client";
import type { Database } from "@/lib/supabase/types";

export type Conversation = Database["public"]["Tables"]["conversations"]["Row"];
export type ChatMessage = Database["public"]["Tables"]["messages"]["Row"];

export const MAX_MESSAGE_LENGTH = 2000;
export const CONVERSAS_KEY = ["chat-conversas"] as const;

/**
 * Devolve a conversa de um membro com o gerente, criando-a se ainda não existir.
 * O membro abre a sua; o gerente pode abrir a de qualquer membro (RLS valida).
 */
export async function getOrCreateConversation(memberId: string): Promise<Conversation> {
  const existing = await getSupabase().from("conversations").select("*").eq("member_id", memberId).maybeSingle();
  if (existing.error) throw existing.error;
  if (existing.data) return existing.data;

  const created = await getSupabase().from("conversations").insert({ member_id: memberId }).select("*").single();
  if (created.error) {
    // 23505 = unique_violation: foi criada entretanto (outro separador ou o gerente)
    if (created.error.code === "23505") {
      const again = await getSupabase().from("conversations").select("*").eq("member_id", memberId).single();
      if (again.error) throw again.error;
      return again.data;
    }
    throw created.error;
  }
  return created.data;
}

/** Conversas visíveis: o gerente vê todas, cada membro só a sua. */
export function useConversas() {
  return useQuery({
    queryKey: CONVERSAS_KEY,
    queryFn: async (): Promise<Conversation[]> => {
      const { data, error } = await getSupabase().from("conversations").select("*").order("last_message_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });
}

/** Mantém conversas e contadores atualizados via WebSocket (montar uma vez, no AppShell). */
export function useChatRealtime() {
  const queryClient = useQueryClient();
  useEffect(() => {
    const channel = getSupabase()
      .channel("chat-conversas")
      .on("postgres_changes", { event: "*", schema: "public", table: "conversations" }, () => {
        void queryClient.invalidateQueries({ queryKey: CONVERSAS_KEY });
      })
      .subscribe((status) => {
        // ao (re)ligar, apanha o que se perdeu enquanto esteve offline
        if (status === "SUBSCRIBED") void queryClient.invalidateQueries({ queryKey: CONVERSAS_KEY });
      });
    return () => {
      void getSupabase().removeChannel(channel);
    };
  }, [queryClient]);
}

/** Mensagens por ler para o utilizador atual (gerente: soma de todas; membro: a sua conversa). */
export function totalPorLer(conversas: Conversation[] | undefined, souGerente: boolean): number {
  return (conversas ?? []).reduce((n, c) => n + (souGerente ? c.gerente_unread : c.member_unread), 0);
}
