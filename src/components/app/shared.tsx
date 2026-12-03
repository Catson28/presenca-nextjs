"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getSupabase } from "@/lib/supabase/client";
import { Label } from "@/components/ui/label";
import type { Database } from "@/lib/supabase/types";
import type { MetaPost, MetaSmart, PubR } from "@/lib/regras";

export type Pessoa = { id: string; nome: string; funcao: string };
export type Goal = Database["public"]["Tables"]["goals"]["Row"];
export type PubRow = Database["public"]["Tables"]["publications"]["Row"];
export type Ausencia = Database["public"]["Tables"]["ausencias"]["Row"];

export function useDados() {
  return useQuery({
    queryKey: ["dados"],
    queryFn: async () => {
      const [p, r, pubs, metas, aus] = await Promise.all([
        getSupabase().from("profiles").select("id, full_name"),
        getSupabase().from("user_roles").select("user_id, role"),
        getSupabase().from("publications").select("*").order("publicado_at", { ascending: false }),
        getSupabase().from("goals").select("*").order("created_at"),
        getSupabase().from("ausencias").select("*").order("dia"),
      ]);
      for (const x of [p, r, pubs, metas, aus]) if (x.error) throw x.error;
      const pessoas: Pessoa[] = (p.data ?? []).map((x) => ({
        id: x.id,
        nome: x.full_name,
        funcao: r.data?.find((y) => y.user_id === x.id)?.role ?? "conteudo",
      }));
      return { pessoas, pubs: pubs.data ?? [], metas: metas.data ?? [], ausencias: aus.data ?? [] };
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
