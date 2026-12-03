import type { Metrica } from "./metas";

export type Num = Exclude<Metrica, "publicacoes">;
export interface PubR {
  id: string;
  user_id: string;
  publicado_em: string; // YYYY-MM-DD
  publicado_at: string; // ISO
  resultados_ok: boolean;
  goal_id?: string | null;
  gostos: number; visualizacoes: number; seguidores: number; mensagens: number; clientes: number;
}
export interface MetaPost { user_id: string; metrica: Metrica; alvo: number; prazo_horas: number }
export interface MetaSmart { id?: string; user_id: string; metrica: Metrica; alvo: number; inicio: string; fim: string; fechada: boolean }

const H = 3600_000;
export const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Prazo do post = maior prazo das metas por post da pessoa (padrão 24 h). */
export function prazoHoras(metasPost: MetaPost[]): number {
  return metasPost.length ? Math.max(...metasPost.map((m) => m.prazo_horas)) : 24;
}
export function prazoTermina(pub: PubR, horas: number): Date {
  return new Date(new Date(pub.publicado_at).getTime() + horas * H);
}

/** Publicações cujo prazo terminou e ainda não têm os resultados reais. */
export function postsPorFechar<T extends PubR>(pubs: T[], metasPost: MetaPost[], agora: Date): T[] {
  const h = prazoHoras(metasPost);
  return pubs.filter((p) => !p.resultados_ok && prazoTermina(p, h) <= agora);
}

/** Publicação ainda dentro do prazo: só pode existir uma de cada vez. */
export function postEmCurso<T extends PubR>(pubs: T[], metasPost: MetaPost[], agora: Date): T | undefined {
  const h = prazoHoras(metasPost);
  return pubs.find((p) => !p.resultados_ok && prazoTermina(p, h) > agora);
}

export function atingeMetasPost(pub: PubR, metasPost: MetaPost[]): boolean {
  if (!pub.resultados_ok) return false;
  const nums = metasPost.filter((m) => m.metrica !== "publicacoes");
  return nums.every((m) => pub[m.metrica as Num] >= m.alvo);
}

export function smartExpirada(m: MetaSmart, agora: Date): boolean {
  return !m.fechada && m.fim < iso(agora);
}

export function resultadoSmart(m: MetaSmart, pubs: PubR[]): number {
  const dentro = pubs.filter((p) => p.user_id === m.user_id && (m.id && p.goal_id ? p.goal_id === m.id : p.publicado_em >= m.inicio && p.publicado_em <= m.fim));
  return m.metrica === "publicacoes" ? dentro.length : dentro.reduce((s, p) => s + p[m.metrica as Num], 0);
}

const fimDeSemana = (d: string) => {
  const w = new Date(d + "T12:00:00").getDay();
  return w === 0 || w === 6;
};

/** Bónus: publicações de sábado/domingo que atingiram todas as metas por post. */
export function bonus(pubs: PubR[], metasPost: MetaPost[]): PubR[] {
  return pubs.filter((p) => fimDeSemana(p.publicado_em) && atingeMetasPost(p, metasPost));
}

/** Dias úteis (seg–sex) entre `de` e ontem sem publicação nem ausência justificada. */
export function faltas(pubs: PubR[], ausencias: string[], de: string, agora: Date): string[] {
  const out: string[] = [];
  const d = new Date(de + "T12:00:00");
  const hoje = iso(agora);
  const comPub = new Set(pubs.map((p) => p.publicado_em));
  const aus = new Set(ausencias);
  while (iso(d) < hoje) {
    const s = iso(d);
    if (!fimDeSemana(s) && !comPub.has(s) && !aus.has(s)) out.push(s);
    d.setDate(d.getDate() + 1);
  }
  return out;
}

/** Ausência só pode ser marcada com pelo menos 24 h antes do início do dia. */
export function podeMarcarAusencia(dia: string, agora: Date): boolean {
  return new Date(dia + "T00:00:00").getTime() - agora.getTime() >= 24 * H;
}

export function fimDoPeriodo(inicio: string, periodo: "semana" | "mes" | "trimestre" | "ano"): string {
  const d = new Date(inicio + "T12:00:00");
  if (periodo === "semana") d.setDate(d.getDate() + 6);
  else {
    d.setMonth(d.getMonth() + (periodo === "mes" ? 1 : periodo === "trimestre" ? 3 : 12));
    d.setDate(d.getDate() - 1);
  }
  return iso(d);
}
