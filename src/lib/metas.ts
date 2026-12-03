export type Metrica = "publicacoes" | "gostos" | "visualizacoes" | "seguidores" | "mensagens" | "clientes";
export type Periodo = "post" | "diaria" | "semanal" | "mensal" | "anual";
export type Canal = "instagram" | "facebook" | "tiktok" | "youtube";

export interface Pub {
  user_id: string;
  canal: Canal;
  publicado_em: string; // YYYY-MM-DD
  gostos: number;
  visualizacoes: number;
  seguidores: number;
  mensagens: number;
  clientes: number;
}
export interface Meta {
  user_id: string;
  metrica: Metrica;
  periodo: Periodo;
  canal: Canal | null;
  alvo: number;
}

export const METRICAS: Record<Metrica, string> = {
  publicacoes: "Publicações",
  gostos: "Gostos",
  visualizacoes: "Visualizações",
  seguidores: "Novos seguidores",
  mensagens: "Mensagens",
  clientes: "Clientes gerados",
};
export const PERIODOS: Record<Periodo, string> = {
  post: "Por publicação",
  diaria: "Diária",
  semanal: "Semanal",
  mensal: "Mensal",
  anual: "Anual",
};
export const CANAIS: Record<Canal, string> = {
  instagram: "Instagram",
  facebook: "Facebook",
  tiktok: "TikTok",
  youtube: "YouTube",
};

const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Início (inclusive) do período que contém `hoje`. Semana começa à segunda. "post" usa o mês corrente. */
export function inicioPeriodo(periodo: Periodo, hoje: Date): string {
  const d = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
  if (periodo === "diaria") return iso(d);
  if (periodo === "semanal") {
    const dow = (d.getDay() + 6) % 7;
    d.setDate(d.getDate() - dow);
    return iso(d);
  }
  if (periodo === "anual") return `${d.getFullYear()}-01-01`;
  return iso(new Date(d.getFullYear(), d.getMonth(), 1));
}

export interface Progresso {
  feito: number;
  alvo: number;
  pct: number;
  atingida: boolean;
  nota: string;
}

export function calcularProgresso(meta: Meta, pubs: Pub[], hoje: Date = new Date()): Progresso {
  const inicio = inicioPeriodo(meta.periodo, hoje);
  const fim = iso(hoje);
  const doPeriodo = pubs.filter(
    (p) =>
      p.user_id === meta.user_id &&
      (!meta.canal || p.canal === meta.canal) &&
      p.publicado_em >= inicio &&
      p.publicado_em <= fim,
  );

  if (meta.periodo === "post") {
    // Cada publicação do mês deve atingir o alvo; progresso = publicações que atingiram / total.
    const total = doPeriodo.length;
    const ok =
      meta.metrica === "publicacoes"
        ? total
        : doPeriodo.filter((p) => p[meta.metrica as Exclude<Metrica, "publicacoes">] >= meta.alvo).length;
    const pct = total === 0 ? 0 : Math.round((ok / total) * 100);
    return { feito: ok, alvo: total, pct, atingida: total > 0 && ok === total, nota: `${ok} de ${total} publicações este mês` };
  }

  const feito =
    meta.metrica === "publicacoes"
      ? doPeriodo.length
      : doPeriodo.reduce((s, p) => s + p[meta.metrica as Exclude<Metrica, "publicacoes">], 0);
  const pct = Math.min(100, Math.round((feito / meta.alvo) * 100));
  return { feito, alvo: meta.alvo, pct, atingida: feito >= meta.alvo, nota: `${feito} de ${meta.alvo}` };
}
