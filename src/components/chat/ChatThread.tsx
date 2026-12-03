"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, CheckCheck, SendHorizontal } from "lucide-react";
import { toast } from "sonner";
import { getSupabase } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { MAX_MESSAGE_LENGTH, type ChatMessage } from "@/lib/chat";

type Props = {
  conversationId: string;
  /** id do utilizador autenticado (remetente das mensagens que enviar) */
  meId: string;
  /** nome da outra pessoa, para o cabeçalho e estado vazio */
  peerName: string;
};

type Status = "connecting" | "live" | "offline";

const time = (iso: string) => new Date(iso).toLocaleTimeString("pt-PT", { hour: "2-digit", minute: "2-digit" });
const day = (iso: string) => new Date(iso).toLocaleDateString("pt-PT", { day: "numeric", month: "long", year: "numeric" });
const sameDay = (a: string, b: string) => new Date(a).toDateString() === new Date(b).toDateString();

/**
 * Conversa em tempo real. Usa o Supabase Realtime (WebSocket) com as mesmas regras RLS da base
 * de dados: cada utilizador só recebe eventos das conversas a que tem acesso.
 */
export function ChatThread({ conversationId, meId, peerName }: Props) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState<Status>("connecting");
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);

  const markRead = useCallback(() => {
    if (document.visibilityState !== "visible") return;
    void getSupabase().rpc("mark_conversation_read", { _conversation_id: conversationId });
  }, [conversationId]);

  const load = useCallback(async () => {
    const { data, error } = await getSupabase()
      .from("messages")
      .select("*")
      .eq("conversation_id", conversationId)
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) {
      toast.error("Não foi possível carregar as mensagens.");
    } else {
      setMessages((data ?? []).reverse());
    }
    setLoading(false);
  }, [conversationId]);

  useEffect(() => {
    setLoading(true);
    setMessages([]);
    setStatus("connecting");
    void load().then(markRead);

    const filter = `conversation_id=eq.${conversationId}`;
    const channel = getSupabase()
      .channel(`chat-${conversationId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter }, (payload) => {
        const m = payload.new as ChatMessage;
        setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]));
        if (m.sender_id !== meId) markRead();
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "messages", filter }, (payload) => {
        const m = payload.new as ChatMessage;
        setMessages((prev) => prev.map((x) => (x.id === m.id ? m : x)));
      })
      .subscribe((s) => {
        if (s === "SUBSCRIBED") {
          setStatus("live");
          void load(); // recupera o que possa ter chegado durante uma desligação
        } else if (s === "CHANNEL_ERROR" || s === "TIMED_OUT" || s === "CLOSED") {
          setStatus("offline");
        }
      });

    window.addEventListener("focus", markRead);
    document.addEventListener("visibilitychange", markRead);
    return () => {
      window.removeEventListener("focus", markRead);
      document.removeEventListener("visibilitychange", markRead);
      void getSupabase().removeChannel(channel);
    };
  }, [conversationId, meId, load, markRead]);

  // Desce para a última mensagem quando chega/envia uma nova.
  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length, loading]);

  async function send() {
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    const { data, error } = await getSupabase()
      .from("messages")
      .insert({ conversation_id: conversationId, sender_id: meId, body })
      .select("*")
      .single();
    if (error) {
      toast.error(
        error.message.includes("rate_limited")
          ? "Estás a enviar mensagens depressa demais. Aguarda um momento."
          : "Não foi possível enviar a mensagem. Tenta novamente.",
      );
    } else {
      setText("");
      setMessages((prev) => (prev.some((x) => x.id === data.id) ? prev : [...prev, data]));
    }
    setSending(false);
  }

  const lastOwnId = [...messages].reverse().find((m) => m.sender_id === meId)?.id;

  return (
    <div className="flex h-full min-h-0 flex-col rounded-lg border border-border bg-card">
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <p className="truncate text-sm font-medium">{peerName}</p>
        <span className="flex items-center gap-2 font-mono text-[0.7rem] text-muted-foreground" aria-live="polite">
          <span className={`h-2 w-2 rounded-full ${status === "live" ? "bg-success" : status === "offline" ? "bg-destructive" : "bg-muted-foreground"}`} />
          {status === "live" ? "Em direto" : status === "offline" ? "Sem ligação" : "A ligar…"}
        </span>
      </div>

      <div ref={listRef} className="flex-1 space-y-1 overflow-y-auto px-4 py-4">
        {loading ? (
          <p className="py-10 text-center text-sm text-muted-foreground">A carregar…</p>
        ) : messages.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted-foreground">Ainda não há mensagens. Escreve a primeira para {peerName}.</p>
        ) : (
          messages.map((m, i) => {
            const mine = m.sender_id === meId;
            const prev = messages[i - 1];
            const newDay = !prev || !sameDay(prev.created_at, m.created_at);
            return (
              <div key={m.id}>
                {newDay && <p className="my-3 text-center font-mono text-[0.65rem] uppercase tracking-wider text-muted-foreground">{day(m.created_at)}</p>}
                <div className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                  <div className={`max-w-[80%] rounded-lg px-3 py-2 text-sm ${mine ? "bg-primary text-primary-foreground" : "bg-secondary text-secondary-foreground"}`}>
                    <p className="whitespace-pre-wrap break-words">{m.body}</p>
                    <p className={`mt-1 flex items-center justify-end gap-1 font-mono text-[0.65rem] ${mine ? "text-primary-foreground/70" : "text-muted-foreground"}`}>
                      {time(m.created_at)}
                      {mine && m.id === lastOwnId && (m.read_at ? <CheckCheck className="h-3 w-3" aria-label="Lida" /> : <Check className="h-3 w-3" aria-label="Enviada" />)}
                    </p>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      <form
        className="flex items-end gap-2 border-t border-border p-3"
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <Textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            // Enter envia; Shift+Enter muda de linha (e não envia a meio de uma composição IME)
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              void send();
            }
          }}
          maxLength={MAX_MESSAGE_LENGTH}
          rows={1}
          placeholder="Escreve uma mensagem…"
          aria-label="Mensagem"
          className="max-h-32 min-h-10 resize-none"
        />
        <Button type="submit" size="icon" disabled={sending || !text.trim()} aria-label="Enviar">
          <SendHorizontal />
        </Button>
      </form>
    </div>
  );
}
