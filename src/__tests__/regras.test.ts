import { describe, it, expect } from "vitest";
import { postsPorFechar, postEmCurso, bonus, faltas, podeMarcarAusencia, smartExpirada, fimDoPeriodo, type PubR } from "@/lib/regras";

const pub = (dia: string, at: string, extra: Partial<PubR> = {}): PubR => ({
  id: dia + at, user_id: "u", publicado_em: dia, publicado_at: at, resultados_ok: false,
  gostos: 0, visualizacoes: 0, seguidores: 0, mensagens: 0, clientes: 0, ...extra,
});

describe("regras do criador", () => {
  it("prazo padrão do post é 24 horas", () => {
    const p = pub("2026-10-28", "2026-10-28T10:00:00Z");
    expect(postsPorFechar([p], [], new Date("2026-10-29T09:59:00Z"))).toHaveLength(0);
    expect(postEmCurso([p], [], new Date("2026-10-29T09:59:00Z"))).toBe(p);
    expect(postsPorFechar([p], [], new Date("2026-10-29T10:00:00Z"))).toHaveLength(1);
  });

  it("fim de semana só conta como bónus se atingir as metas por post", () => {
    const metas = [{ user_id: "u", metrica: "gostos" as const, alvo: 100, prazo_horas: 24 }];
    const sabadoOk = pub("2026-10-31", "x", { resultados_ok: true, gostos: 150 });
    const domingoFraco = pub("2026-11-01", "y", { resultados_ok: true, gostos: 50 });
    const segundaOk = pub("2026-11-02", "z", { resultados_ok: true, gostos: 500 });
    expect(bonus([sabadoOk, domingoFraco, segundaOk], metas)).toEqual([sabadoOk]);
  });

  it("falta = dia útil sem publicação nem ausência; fim de semana não é falta", () => {
    // seg 26 com pub, ter 27 ausência, qua 28 nada, sáb/dom ignorados
    const r = faltas([pub("2026-10-26", "a")], ["2026-10-27"], "2026-10-26", new Date("2026-11-02T08:00:00"));
    expect(r).toEqual(["2026-10-28", "2026-10-29", "2026-10-30"]);
  });

  it("ausência exige 24 horas de antecedência", () => {
    expect(podeMarcarAusencia("2026-10-30", new Date("2026-10-29T08:00:00"))).toBe(false);
    expect(podeMarcarAusencia("2026-10-30", new Date("2026-10-28T23:00:00"))).toBe(true);
  });

  it("meta SMART expira depois do último dia e mês termina na véspera", () => {
    expect(smartExpirada({ user_id: "u", metrica: "publicacoes", alvo: 20, inicio: "2026-10-01", fim: "2026-10-31", fechada: false }, new Date("2026-11-01T09:00:00"))).toBe(true);
    expect(fimDoPeriodo("2026-10-01", "mes")).toBe("2026-10-31");
  });
});

import { resultadoSmart } from "@/lib/regras";
describe("meta SMART agrupa publicações", () => {
  it("só conta publicações ligadas a essa meta", () => {
    const m = { id: "g1", user_id: "u", metrica: "gostos" as const, alvo: 100, inicio: "2026-10-01", fim: "2026-10-31", fechada: false };
    const a = pub("2026-10-05", "a", { goal_id: "g1", gostos: 40 });
    const b = pub("2026-10-06", "b", { goal_id: "g2", gostos: 500 });
    expect(resultadoSmart(m, [a, b])).toBe(40);
  });
});
