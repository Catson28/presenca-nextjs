import { describe, it, expect } from "vitest";
import { calcularProgresso, inicioPeriodo, type Pub } from "@/lib/metas";

const hoje = new Date(2026, 9, 28); // quarta, 28 out 2026
const pub = (d: string, extra: Partial<Pub> = {}): Pub => ({
  user_id: "u1", canal: "instagram", publicado_em: d, gostos: 0, visualizacoes: 0, seguidores: 0, mensagens: 0, clientes: 0, ...extra,
});

describe("metas", () => {
  it("semana começa na segunda-feira", () => {
    expect(inicioPeriodo("semanal", hoje)).toBe("2026-10-26");
  });

  it("meta diária conta só publicações de hoje", () => {
    const r = calcularProgresso(
      { user_id: "u1", metrica: "publicacoes", periodo: "diaria", canal: null, alvo: 2 },
      [pub("2026-10-28"), pub("2026-10-27")], hoje,
    );
    expect(r.feito).toBe(1);
    expect(r.atingida).toBe(false);
  });

  it("meta por canal ignora outros canais", () => {
    const r = calcularProgresso(
      { user_id: "u1", metrica: "gostos", periodo: "mensal", canal: "tiktok", alvo: 100 },
      [pub("2026-10-05", { canal: "tiktok", gostos: 80 }), pub("2026-10-06", { gostos: 500 })], hoje,
    );
    expect(r.feito).toBe(80);
  });

  it("meta por publicação exige que cada post atinja o alvo", () => {
    const r = calcularProgresso(
      { user_id: "u1", metrica: "visualizacoes", periodo: "post", canal: null, alvo: 1000 },
      [pub("2026-10-02", { visualizacoes: 1500 }), pub("2026-10-03", { visualizacoes: 400 })], hoje,
    );
    expect(r.feito).toBe(1);
    expect(r.alvo).toBe(2);
    expect(r.atingida).toBe(false);
  });
});
