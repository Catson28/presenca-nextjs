"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getDados } from "@/actions/app";
import { Label } from "@/components/ui/label";
import type { MetaPost, MetaSmart, PubR } from "@/lib/regras";

export type Pessoa = { id: string; nome: string; funcao: string };
export type { Ausencia, Goal, PubRow } from "@/actions/app";
import type { Goal, PubRow } from "@/actions/app";

export function useDados() {
  return useQuery({
    queryKey: ["dados"],
    queryFn: async () => {
      const r = await getDados();
      if (!r.ok) throw new Error(r.error);
      const pessoas: Pessoa[] = r.data.pessoas;
      return { pessoas, pubs: r.data.pubs, metas: r.data.metas, ausencias: r.data.ausencias };
    },
  });
}
export type Dados = NonNullable<ReturnType<typeof useDados>["data"]>;

export function useRecarregar() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: ["dados"] });
}

/** Tudo o que pertence a uma pessoa, já no formato das regras. */
export function daPessoa(d: Dados, id: string) {
  const pubs = d.pubs.filter((p) => p.user_id === id) as PubR[] & PubRow[];
  const metasPost = d.metas.filter((m) => m.user_id === id && m.tipo === "post") as unknown as (MetaPost & Goal)[];
  const smarts = d.metas.filter((m) => m.user_id === id && m.tipo === "smart" && m.fim) as unknown as (MetaSmart & Goal)[];
  const smartAtual = smarts.find((m) => !m.fechada);
  const ausencias = d.ausencias.filter((a) => a.user_id === id);
  return { pubs, metasPost, smarts, smartAtual, ausencias };
}

export function Campo({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="space-y-1.5"><Label>{label}</Label>{children}</div>;
}
export function Vazio({ texto }: { texto: string }) {
  return <p className="text-muted-foreground text-sm">{texto}</p>;
}
export function Numero({ valor, label, tom }: { valor: React.ReactNode; label: string; tom?: "ok" | "mau" | undefined }) {
  return (
    <div className="rounded-xl border bg-card p-4">
      <div className={`font-display text-3xl font-bold ${tom === "ok" ? "text-success" : tom === "mau" ? "text-destructive" : ""}`}>{valor}</div>
      <div className="text-sm text-muted-foreground">{label}</div>
    </div>
  );
}
export const dataPt = (s: string) => s.split("-").reverse().join("/");
export const horaPt = (d: Date) => d.toLocaleString("pt-PT", { weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
