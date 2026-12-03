"use server";

import { query, queryOne } from "@/lib/db";
import { AccessError, requireUser, run } from "@/lib/guards";

/**
 * Chat gerente <-> membro da equipa. Cada membro só vê a sua conversa; o gerente vê todas.
 * Sem WebSocket: o browser pergunta por novidades a cada poucos segundos (polling).
 */

export type Conversation = {
  id: string;
  member_id: string;
  last_message_at: string;
  last_message_preview: string;
  gerente_unread: number;
  member_unread: number;
  created_at: string;
};
export type ChatMessage = {
  id: string;
  conversation_id: string;
  sender_id: string;
  body: string;
  read_at: string | null;
  created_at: string;
};

const isUuid = (s: string) => /^[0-9a-f-]{36}$/i.test(s);

/** O utilizador pode ver/escrever nesta conversa? Devolve a conversa e se é o membro dela. */
async function access(conversationId: string) {
  const s = await requireUser();
  const c = await queryOne<Conversation>(`select * from conversations where id = $1`, [isUuid(conversationId) ? conversationId : null]);
  if (!c) throw new AccessError("Conversa não encontrada.");
  const isMember = c.member_id === s.userId;
  if (!isMember && !s.gerente) throw new AccessError("Sem acesso a esta conversa.");
  return { s, c, isMember };
}

/** Conversas visíveis: o gerente vê todas, cada membro só a sua. */
export async function getConversas() {
  return run(async () => {
    const s = await requireUser();
    return s.gerente
      ? query<Conversation>(`select * from conversations order by last_message_at desc`)
      : query<Conversation>(`select * from conversations where member_id = $1`, [s.userId]);
  });
}

/**
 * Abre (ou cria) a conversa de um membro com o gerente. O membro abre a sua;
 * o gerente pode abrir a de qualquer membro (não a de outro gerente nem a sua).
 */
export async function abrirConversa(memberId: string) {
  return run(async () => {
    const s = await requireUser();
    if (s.gerente) {
      if (memberId === s.userId) throw new AccessError("O gerente não tem conversa consigo próprio.");
      const alvo = await queryOne(`select 1 from "user" u where u.id = $1 and not exists
                                   (select 1 from user_roles r where r.user_id = u.id and r.role = 'gerente')`, [memberId]);
      if (!alvo) throw new AccessError("Pessoa não encontrada.");
    } else if (memberId !== s.userId) {
      throw new AccessError("Sem acesso a esta conversa.");
    }
    const c = await queryOne<Conversation>(
      `insert into conversations (member_id) values ($1)
       on conflict (member_id) do update set member_id = excluded.member_id
       returning *`,
      [memberId],
    );
    return c!;
  });
}

/** Últimas 200 mensagens (por ordem cronológica). */
export async function getMessages(conversationId: string) {
  return run(async () => {
    const { c } = await access(conversationId);
    const rows = await query<ChatMessage>(
      `select * from messages where conversation_id = $1 order by created_at desc limit 200`,
      [c.id],
    );
    return rows.reverse();
  });
}

export async function sendMessage(conversationId: string, body: string) {
  return run(async () => {
    const { s, c } = await access(conversationId);
    const text = body.trim();
    if (!text || text.length > 2000) throw new AccessError("A mensagem tem de ter entre 1 e 2000 caracteres.");
    const m = await queryOne<ChatMessage>(
      `insert into messages (conversation_id, sender_id, body) values ($1, $2, $3) returning *`,
      [c.id, s.userId, text],
    );
    return m!;
  });
}

/** Marca como lidas as mensagens da outra pessoa. */
export async function markConversationRead(conversationId: string) {
  return run(async () => {
    const { c, isMember } = await access(conversationId);
    if (isMember) {
      await query(`update messages set read_at = now() where conversation_id = $1 and sender_id <> $2 and read_at is null`, [c.id, c.member_id]);
      await query(`update conversations set member_unread = 0 where id = $1`, [c.id]);
    } else {
      await query(`update messages set read_at = now() where conversation_id = $1 and sender_id = $2 and read_at is null`, [c.id, c.member_id]);
      await query(`update conversations set gerente_unread = 0 where id = $1`, [c.id]);
    }
    return null;
  });
}
