"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, CheckCheck, SendHorizontal } from "lucide-react";
import { toast } from "sonner";
import { getMessages, markConversationRead, sendMessage } from "@/actions/chat";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { MAX_MESSAGE_LENGTH, POLL_MS, type ChatMessage } from "@/lib/chat";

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
 * Conversa quase em tempo real: o browser pergunta ao servidor por mensagens novas a cada
 * poucos segundos (só com o separador visível). O servidor só devolve conversas a que o
 * utilizador tem acesso.
 */
export function ChatThread({ conversationId, meId, peerName }: Props) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState<Status>("connecting");
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  // id da última mensagem recebida (da outra pessoa): quando muda, marcamos como lida.
  const lastIncomingId = useRef<string | undefined>(undefined);

  const markRead = useCallback(() => {
    if (document.visibilityState !== "visible") return;
    void markConversationRead(conversationId);
  }, [conversationId]);

  const load = useCallback(async () => {
    const res = await getMessages(conversationId);
    if (!res.ok) {
      setStatus("offline");
      return false;
    }
    setStatus("live");
    lastIncomingId.current = [...res.data].reverse().find((m) => m.sender_id !== meId)?.id;
    setMessages((prev) => {
      const next = res.data;
      // Evita re-renderizar quando nada mudou.
      const same = prev.length === next.length && prev.every((m, i) => m.id === next[i]!.id && m.read_at === next[i]!.read_at);
      return same ? prev : next;
    });
    return true;
  }, [conversationId, meId]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setMessages([]);
    setStatus("connecting");
    lastIncomingId.current = undefined;
    void load().then((ok) => {
      if (!active) return;
      setLoading(false);
      if (ok) markRead();
    });

    const tick = async () => {
      if (document.visibilityState !== "visible") return;
      const before = lastIncomingId.current;
      await load();
      if (active && lastIncomingId.current !== before) markRead();
    };
    const timer = window.setInterval(() => void tick(), POLL_MS);
    const onFocus = () => {
      void tick();
      markRead();
    };

    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [conversationId, load, markRead]);

  // Desce para a última mensagem quando chega/envia uma nova.
  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length, loading]);

  async function send() {
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    const res = await sendMessage(conversationId, body);
    if (!res.ok) {
      toast.error(res.error);
    } else {
      setText("");
      const m = res.data;
      setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]));
    }
    setSending(false);
  }

  const lastOwnId = [...messages].reverse().find((m) => m.sender_id === meId)?.id;

  return (
    <div className="flex h-full min-h-0 flex-col rounded-lg border border-border bg-card">
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <p className="truncate text-sm font-medium">{peerName}</p>
        <span className="flex items-center gap-2 font-mono text-[0.7rem] text-muted-foreground" aria-live="polite">
          <span className={`h-2 w-2 rounded-full ${status === "live" ? "bg-primary" : status === "offline" ? "bg-destructive" : "bg-warning"}`} />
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
