"use client";

import { useState } from "react";
import { getSupabase } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { ExternalLink, Clock } from "lucide-react";
import { CANAIS, METRICAS, type Canal } from "@/lib/metas";
import {
  atingeMetasPost, bonus, faltas, podeMarcarAusencia, postEmCurso, postsPorFechar, prazoHoras, prazoTermina,
  resultadoSmart, smartExpirada, iso, type Num, type PubR,
} from "@/lib/regras";
import { Campo, Numero, Vazio, dataPt, daPessoa, horaPt, useRecarregar, type Dados, type PubRow } from "./shared";
import { ConfigurarMetas } from "./ConfigurarMetas";

export function Criador({ dados, userId }: { dados: Dados; userId: string }) {
  const eu = daPessoa(dados, userId);
  const agora = new Date();
  const expirada = eu.smartAtual && smartExpirada(eu.smartAtual, agora) ? eu.smartAtual : undefined;

  if (expirada) return <FecharSmart meta={expirada} pubs={eu.pubs} />;
  if (!eu.smartAtual)
    return (
      <ConfigurarMetas
        userId={userId}
        comPosts={eu.metasPost.length === 0}
        titulo={eu.smarts.length ? "Define a próxima meta principal" : "Bem-vindo! Antes de começar, define as tuas metas"}
      />
    );

  return (
    <Tabs defaultValue="painel">
      <TabsList>
        <TabsTrigger value="painel">O meu desempenho</TabsTrigger>
        <TabsTrigger value="publicar">Publicar</TabsTrigger>
        <TabsTrigger value="ausencias">Ausências</TabsTrigger>
      </TabsList>
      <TabsContent value="painel" className="mt-6"><Painel dados={dados} userId={userId} /></TabsContent>
      <TabsContent value="publicar" className="mt-6"><Publicar dados={dados} userId={userId} /></TabsContent>
      <TabsContent value="ausencias" className="mt-6"><Ausencias dados={dados} userId={userId} /></TabsContent>
    </Tabs>
  );
}

export function Painel({ dados, userId }: { dados: Dados; userId: string }) {
  const eu = daPessoa(dados, userId);
  const agora = new Date();
  const s = eu.smartAtual;
  const feito = s ? resultadoSmart(s, eu.pubs) : 0;
  const fechadas = eu.pubs.filter((p) => p.resultados_ok);
  const atingiram = fechadas.filter((p) => atingeMetasPost(p, eu.metasPost)).length;
  const inicioMes = iso(new Date(agora.getFullYear(), agora.getMonth(), 1));
  const f = faltas(eu.pubs.filter((p) => p.publicado_em >= inicioMes), eu.ausencias.map((a) => a.dia), inicioMes, agora);
  const b = bonus(eu.pubs, eu.metasPost);

  return (
    <div className="space-y-6">
      {s && (
        <div className="rounded-xl border bg-card p-6">
          <div className="flex justify-between items-start flex-wrap gap-2">
            <div>
              <div className="text-sm text-muted-foreground">Meta principal · {dataPt(s.inicio)} a {dataPt(s.fim)}</div>
              <div className="font-display text-2xl font-bold">{s.alvo} {METRICAS[s.metrica].toLowerCase()}</div>
            </div>
            <div className="font-display text-4xl font-bold text-primary">{feito}<span className="text-lg text-muted-foreground">/{s.alvo}</span></div>
          </div>
          <Progress value={Math.min(100, (feito / s.alvo) * 100)} className="mt-4 h-3" />
        </div>
      )}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Numero valor={eu.pubs.length} label="Publicações no total" />
        <Numero valor={fechadas.length ? `${Math.round((atingiram / fechadas.length) * 100)}%` : "—"} label="Posts que atingiram a meta" tom={fechadas.length && atingiram === fechadas.length ? "ok" : undefined} />
        <Numero valor={f.length} label="Dias úteis em falta este mês" tom={f.length ? "mau" : "ok"} />
        <Numero valor={b.length} label="Bónus de fim de semana" tom={b.length ? "ok" : undefined} />
      </div>
      <div className="rounded-xl border bg-card p-5">
        <h3 className="font-display font-semibold mb-3">Metas por publicação</h3>
        {eu.metasPost.map((m) => (
          <div key={m.id} className="text-sm py-1">Pelo menos <b>{m.alvo}</b> {METRICAS[m.metrica].toLowerCase()} em {m.prazo_horas} h</div>
        ))}
        {!eu.metasPost.length && <Vazio texto="Sem metas por publicação." />}
      </div>
      {f.length > 0 && (
        <div className="rounded-xl border border-destructive/40 bg-card p-5 text-sm">
          <b>Dias sem publicação nem ausência marcada:</b> {f.map(dataPt).join(", ")}
        </div>
      )}
    </div>
  );
}

function Publicar({ dados, userId }: { dados: Dados; userId: string }) {
  const eu = daPessoa(dados, userId);
  const agora = new Date();
  const recarregar = useRecarregar();
  const porFechar = postsPorFechar(eu.pubs, eu.metasPost, agora);
  const emCurso = postEmCurso(eu.pubs, eu.metasPost, agora);
  const [cedo, setCedo] = useState(false);
  const [f, setF] = useState({ titulo: "", url: "", canal: "instagram" });

  async function guardar(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (!/^https?:\/\//i.test(f.url)) return void toast.error("O link tem de começar por http:// ou https://");
    const { error } = await getSupabase().from("publications").insert({ titulo: f.titulo, url: f.url, canal: f.canal as Canal, publicado_em: iso(new Date()), goal_id: eu.smartAtual?.id ?? null });
    if (error) return void toast.error("Não foi possível guardar.");
    toast.success("Publicação registada. O prazo começou a contar.");
    setF({ titulo: "", url: "", canal: "instagram" });
    recarregar();
  }

  const h = prazoHoras(eu.metasPost);
  let topo: React.ReactNode;
  if (porFechar.length) {
    topo = <Resultados pub={porFechar[0]!} aviso={`O prazo desta publicação terminou. Preenche os números reais antes de publicar outra${porFechar.length > 1 ? ` (faltam ${porFechar.length})` : ""}.`} />;
  } else if (emCurso) {
    topo = cedo ? (
      <Resultados pub={emCurso} aviso="Preencher os resultados agora fecha esta publicação antes do prazo." aoGuardar={() => setCedo(false)} />
    ) : (
      <div className="rounded-xl border bg-card p-5 space-y-3">
        <div className="flex items-center gap-2 font-display font-semibold"><Clock className="size-4 text-primary" /> Publicação em curso</div>
        <div className="font-medium">{emCurso.titulo}</div>
        <p className="text-sm text-muted-foreground">O prazo termina {horaPt(prazoTermina(emCurso, h))}. Só depois de preencheres os resultados podes registar a próxima.</p>
        <Button variant="outline" onClick={() => setCedo(true)}>Preencher resultados já</Button>
      </div>
    );
  } else {
    topo = (
      <form onSubmit={guardar} className="rounded-xl border bg-card p-5 space-y-3">
        <h3 className="font-display text-lg font-semibold">Nova publicação</h3>
        <Campo label="O que publicaste"><Input required value={f.titulo} onChange={(e) => setF({ ...f, titulo: e.target.value })} /></Campo>
        <Campo label="Link"><Input required type="url" value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} placeholder="https://…" /></Campo>
        <Campo label="Canal">
          <Select value={f.canal} onValueChange={(v) => setF({ ...f, canal: v })}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>{Object.entries(CANAIS).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent>
          </Select>
        </Campo>
        <p className="text-xs text-muted-foreground">Os números reais preenchem-se quando acabar o prazo de {h} h.</p>
        <Button className="w-full">Registar</Button>
      </form>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
      <div>{topo}</div>
      <div className="space-y-2"><h3 className="font-display font-semibold">Publicações desta meta principal</h3><ListaPubs pubs={(eu.pubs as PubRow[]).filter((p) => resultadoSmartPertence(p, eu.smartAtual))} metasPost={eu.metasPost} /></div>
    </div>
  );
}

function Resultados({ pub, aviso, aoGuardar }: { pub: PubRow; aviso: string; aoGuardar?: () => void }) {
  const recarregar = useRecarregar();
  const campos: Num[] = ["gostos", "visualizacoes", "seguidores", "mensagens", "clientes"];
  const [v, setV] = useState<Record<Num, string>>(Object.fromEntries(campos.map((c) => [c, String(pub[c] || "")])) as Record<Num, string>);
  async function guardar(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    const { error } = await getSupabase().from("publications").update({ ...Object.fromEntries(campos.map((c) => [c, +v[c] || 0])), resultados_ok: true }).eq("id", pub.id);
    if (error) return void toast.error("Não foi possível guardar.");
    toast.success("Resultados guardados.");
    aoGuardar?.();
    recarregar();
  }
  return (
    <form onSubmit={guardar} className="rounded-xl border-2 border-primary bg-card p-5 space-y-3">
      <h3 className="font-display text-lg font-semibold">Resultados reais</h3>
      <p className="text-sm text-muted-foreground">{aviso}</p>
      <div className="font-medium">{pub.titulo}</div>
      <a href={pub.url} target="_blank" rel="noreferrer" className="text-sm text-primary break-all">{pub.url}</a>
      <div className="grid grid-cols-2 gap-3">
        {campos.map((c) => (
          <Campo key={c} label={METRICAS[c]}><Input type="number" min={0} required value={v[c]} onChange={(e) => setV({ ...v, [c]: e.target.value })} /></Campo>
        ))}
      </div>
      <Button className="w-full">Guardar resultados</Button>
    </form>
  );
}

export function ListaPubs({ pubs, metasPost, nome }: { pubs: PubRow[]; metasPost: Parameters<typeof atingeMetasPost>[1]; nome?: (id: string) => string }) {
  if (!pubs.length) return <div className="rounded-xl border bg-card p-6"><Vazio texto="Nenhuma publicação ainda." /></div>;
  return (
    <div className="rounded-xl border bg-card divide-y">
      {pubs.map((p) => {
        const ok = atingeMetasPost(p as PubR, metasPost);
        const w = new Date(p.publicado_em + "T12:00:00").getDay();
        return (
          <div key={p.id} className="p-4">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs text-muted-foreground">{dataPt(p.publicado_em)}</span>
              <span className="font-medium">{p.titulo}</span>
              <Badge variant="secondary">{CANAIS[p.canal]}</Badge>
              {nome && <span className="text-xs text-muted-foreground">{nome(p.user_id)}</span>}
              {!p.resultados_ok ? <Badge variant="outline">À espera dos resultados</Badge> : ok ? <Badge className="bg-success text-primary-foreground">Meta atingida</Badge> : <Badge variant="destructive">Meta não atingida</Badge>}
              {(w === 0 || w === 6) && ok && <Badge>Bónus</Badge>}
            </div>
            <a href={p.url} target="_blank" rel="noreferrer" className="text-sm text-primary inline-flex items-center gap-1 break-all">{p.url} <ExternalLink className="size-3 shrink-0" /></a>
            {p.resultados_ok && (
              <div className="text-xs text-muted-foreground mt-1">{p.gostos} gostos · {p.visualizacoes} visualizações · {p.seguidores} seguidores · {p.mensagens} mensagens · {p.clientes} clientes</div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function FecharSmart({ meta, pubs }: { meta: NonNullable<ReturnType<typeof daPessoa>["smartAtual"]>; pubs: PubRow[] }) {
  const recarregar = useRecarregar();
  const auto = resultadoSmart(meta, pubs as PubR[]);
  const [valor, setValor] = useState(String(auto));
  const porFechar = pubs.filter((p) => !p.resultados_ok && resultadoSmartPertence(p, meta));
  async function fechar(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    const { error } = await getSupabase().from("goals").update({ fechada: true, resultado: +valor }).eq("id", meta.id);
    if (error) return void toast.error("Não foi possível fechar a meta.");
    recarregar();
  }
  return (
    <form onSubmit={fechar} className="rounded-xl border bg-card p-6 space-y-4 max-w-xl">
      <h2 className="font-display text-2xl font-bold">A tua meta principal terminou</h2>
      <p className="text-muted-foreground">{dataPt(meta.inicio)} a {dataPt(meta.fim)} · alvo {meta.alvo} {METRICAS[meta.metrica].toLowerCase()}</p>
      {porFechar.length > 0 && <p className="text-sm text-destructive">Ainda tens {porFechar.length} publicação(ões) sem resultados neste período. O total pode estar incompleto.</p>}
      <Campo label="Resultado real alcançado"><Input type="number" min={0} required value={valor} onChange={(e) => setValor(e.target.value)} /></Campo>
      <p className="text-sm">{+valor >= meta.alvo ? "✅ Meta atingida" : `❌ Faltaram ${meta.alvo - +valor}`}</p>
      <Button className="w-full">Confirmar e definir a próxima meta</Button>
    </form>
  );
}

function Ausencias({ dados, userId }: { dados: Dados; userId: string }) {
  const eu = daPessoa(dados, userId);
  const recarregar = useRecarregar();
  const amanha2 = new Date(); amanha2.setDate(amanha2.getDate() + 2);
  const [dia, setDia] = useState(iso(amanha2));
  const [motivo, setMotivo] = useState("");
  async function marcar(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (!podeMarcarAusencia(dia, new Date())) return void toast.error("Tens de marcar com pelo menos 24 horas de antecedência.");
    const { error } = await getSupabase().from("ausencias").insert({ dia, motivo });
    if (error) return void toast.error(error.message.includes("antecedência") ? "Tens de marcar com pelo menos 24 horas de antecedência." : "Não foi possível marcar (talvez esse dia já esteja marcado).");
    toast.success("Ausência marcada.");
    setMotivo("");
    recarregar();
  }
  return (
    <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
      <form onSubmit={marcar} className="rounded-xl border bg-card p-5 space-y-3 h-fit">
        <h3 className="font-display text-lg font-semibold">Marcar dia sem conteúdo</h3>
        <p className="text-sm text-muted-foreground">De segunda a sexta é obrigatório publicar. Se não puderes, marca com pelo menos 24 horas de antecedência.</p>
        <Campo label="Dia"><Input type="date" required value={dia} onChange={(e) => setDia(e.target.value)} /></Campo>
        <Campo label="Motivo"><Textarea required minLength={5} value={motivo} onChange={(e) => setMotivo(e.target.value)} /></Campo>
        <Button className="w-full">Marcar</Button>
      </form>
      <div className="rounded-xl border bg-card divide-y">
        {!eu.ausencias.length && <div className="p-6"><Vazio texto="Sem ausências marcadas." /></div>}
        {eu.ausencias.map((a) => (
          <div key={a.id} className="p-4"><div className="font-medium">{dataPt(a.dia)}</div><div className="text-sm text-muted-foreground">{a.motivo}</div></div>
        ))}
      </div>
    </div>
  );
}

function resultadoSmartPertence(p: PubRow, m?: { id: string; inicio: string | null; fim: string | null }): boolean {
  if (!m) return false;
  return p.goal_id ? p.goal_id === m.id : !!m.inicio && !!m.fim && p.publicado_em >= m.inicio && p.publicado_em <= m.fim;
}
