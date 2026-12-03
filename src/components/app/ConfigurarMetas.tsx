"use client";

import { useState } from "react";
import { getSupabase } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import { METRICAS, type Metrica } from "@/lib/metas";
import { fimDoPeriodo, iso } from "@/lib/regras";
import { Campo, useRecarregar } from "./shared";

type Linha = { metrica: Metrica; alvo: string; prazo: string };
const PER = { semana: "1 semana", mes: "1 mês", trimestre: "3 meses", ano: "1 ano" } as const;

/** Define a meta SMART (principal) e, se pedido, as metas por publicação. */
export function ConfigurarMetas({ userId, comPosts, titulo, aoTerminar }: { userId: string; comPosts: boolean; titulo: string; aoTerminar?: () => void }) {
  const recarregar = useRecarregar();
  const [metrica, setMetrica] = useState<Metrica>("publicacoes");
  const [alvo, setAlvo] = useState("20");
  const [periodo, setPeriodo] = useState<keyof typeof PER>("mes");
  const [inicio, setInicio] = useState(iso(new Date()));
  const [linhas, setLinhas] = useState<Linha[]>([{ metrica: "visualizacoes", alvo: "500", prazo: "24" }]);
  const [busy, setBusy] = useState(false);

  async function guardar(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setBusy(true);
    const rows = [{ user_id: userId, tipo: "smart", metrica, alvo: +alvo, periodo: "mensal" as const, inicio, fim: fimDoPeriodo(inicio, periodo) }];
    const posts = comPosts
      ? linhas.filter((l) => +l.alvo > 0).map((l) => ({ user_id: userId, tipo: "post", metrica: l.metrica, alvo: +l.alvo, periodo: "post" as const, prazo_horas: +l.prazo || 24 }))
      : [];
    const { error } = await getSupabase().from("goals").insert([...rows, ...posts]);
    setBusy(false);
    if (error) return void toast.error("Não foi possível guardar as metas.");
    toast.success("Metas guardadas.");
    await recarregar();
    aoTerminar?.();
  }

  return (
    <form onSubmit={guardar} className="rounded-xl border bg-card p-6 space-y-6 max-w-2xl">
      <h2 className="font-display text-2xl font-bold">{titulo}</h2>
      <section className="space-y-3">
        <h3 className="font-semibold">Meta principal (SMART)</h3>
        <p className="text-sm text-muted-foreground">O grande objetivo para o período. No fim, regista-se o que foi alcançado.</p>
        <div className="grid sm:grid-cols-2 gap-3">
          <Campo label="O que conta">
            <Select value={metrica} onValueChange={(v) => setMetrica(v as Metrica)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{Object.entries(METRICAS).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent>
            </Select>
          </Campo>
          <Campo label="Alvo"><Input type="number" min={1} required value={alvo} onChange={(e) => setAlvo(e.target.value)} /></Campo>
          <Campo label="Duração">
            <Select value={periodo} onValueChange={(v) => setPeriodo(v as keyof typeof PER)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{Object.entries(PER).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent>
            </Select>
          </Campo>
          <Campo label="Começa em"><Input type="date" required value={inicio} onChange={(e) => setInicio(e.target.value)} /></Campo>
        </div>
      </section>
      {comPosts && (
        <section className="space-y-3">
          <h3 className="font-semibold">Meta por publicação</h3>
          <p className="text-sm text-muted-foreground">Quanto cada publicação deve alcançar dentro do prazo. O prazo padrão é 24 horas.</p>
          {linhas.map((l, i) => (
            <div key={i} className="grid grid-cols-[1fr_90px_90px_auto] gap-2 items-end">
              <Campo label={i === 0 ? "Métrica" : ""}>
                <Select value={l.metrica} onValueChange={(v) => setLinhas(linhas.map((x, j) => (j === i ? { ...x, metrica: v as Metrica } : x)))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{Object.entries(METRICAS).filter(([k]) => k !== "publicacoes").map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent>
                </Select>
              </Campo>
              <Campo label={i === 0 ? "Mínimo" : ""}><Input type="number" min={1} value={l.alvo} onChange={(e) => setLinhas(linhas.map((x, j) => (j === i ? { ...x, alvo: e.target.value } : x)))} /></Campo>
              <Campo label={i === 0 ? "Prazo (h)" : ""}><Input type="number" min={1} value={l.prazo} onChange={(e) => setLinhas(linhas.map((x, j) => (j === i ? { ...x, prazo: e.target.value } : x)))} /></Campo>
              <Button type="button" variant="ghost" size="icon" onClick={() => setLinhas(linhas.filter((_, j) => j !== i))} aria-label="Remover"><Trash2 className="size-4" /></Button>
            </div>
          ))}
          <Button type="button" variant="outline" size="sm" onClick={() => setLinhas([...linhas, { metrica: "gostos", alvo: "100", prazo: "24" }])}><Plus className="size-4" /> Outra métrica</Button>
        </section>
      )}
      <Button disabled={busy} className="w-full">Guardar e começar</Button>
    </form>
  );
}
