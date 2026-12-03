"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { METRICAS } from "@/lib/metas";
import { atingeMetasPost, bonus, faltas, iso, resultadoSmart, type PubR } from "@/lib/regras";
import { Vazio, dataPt, daPessoa, type Dados } from "./shared";
import { FUNCOES } from "./funcoes";
import { ListaPubs } from "./Criador";
import { ConfigurarMetas } from "./ConfigurarMetas";

export function Gerente({ dados }: { dados: Dados }) {
  const equipa = dados.pessoas.filter((p) => p.funcao !== "gerente");
  const [filtro, setFiltro] = useState("todos");
  const [pessoaMeta, setPessoaMeta] = useState("");
  const nome = (id: string) => dados.pessoas.find((p) => p.id === id)?.nome ?? "—";
  const lista = dados.pubs.filter((p) => filtro === "todos" || p.user_id === filtro);
  const todasPost = dados.metas.filter((m) => m.tipo === "post");

  return (
    <Tabs defaultValue="equipa">
      <TabsList>
        <TabsTrigger value="equipa">Equipa</TabsTrigger>
        <TabsTrigger value="pubs">Publicações</TabsTrigger>
        <TabsTrigger value="metas">Definir metas</TabsTrigger>
      </TabsList>
      <TabsContent value="equipa" className="mt-6">
        {!equipa.length ? <Vazio texto="Ainda ninguém da equipa criou conta." /> : (
          <div className="grid gap-4 md:grid-cols-2">{equipa.map((p) => <CartaoPessoa key={p.id} dados={dados} id={p.id} />)}</div>
        )}
      </TabsContent>
      <TabsContent value="pubs" className="mt-6 space-y-4">
        <Select value={filtro} onValueChange={setFiltro}>
          <SelectTrigger className="max-w-xs"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Toda a equipa</SelectItem>
            {equipa.map((p) => <SelectItem key={p.id} value={p.id}>{p.nome}</SelectItem>)}
          </SelectContent>
        </Select>
        <ListaPubs pubs={lista} metasPost={todasPost as never} nome={nome} />
      </TabsContent>
      <TabsContent value="metas" className="mt-6 space-y-4">
        <Select value={pessoaMeta} onValueChange={setPessoaMeta}>
          <SelectTrigger className="max-w-xs"><SelectValue placeholder="Para quem?" /></SelectTrigger>
          <SelectContent>{equipa.map((p) => <SelectItem key={p.id} value={p.id}>{p.nome}</SelectItem>)}</SelectContent>
        </Select>
        {pessoaMeta && <ConfigurarMetas key={pessoaMeta} userId={pessoaMeta} comPosts titulo={`Novas metas para ${nome(pessoaMeta)}`} aoTerminar={() => setPessoaMeta("")} />}
      </TabsContent>
    </Tabs>
  );
}

function CartaoPessoa({ dados, id }: { dados: Dados; id: string }) {
  const p = dados.pessoas.find((x) => x.id === id)!;
  const eu = daPessoa(dados, id);
  const agora = new Date();
  const s = eu.smartAtual;
  const feito = s ? resultadoSmart(s, eu.pubs) : 0;
  const fechadasPosts = eu.pubs.filter((x) => x.resultados_ok);
  const ok = fechadasPosts.filter((x) => atingeMetasPost(x as PubR, eu.metasPost)).length;
  const inicioMes = iso(new Date(agora.getFullYear(), agora.getMonth(), 1));
  const f = faltas(eu.pubs, eu.ausencias.map((a) => a.dia), inicioMes, agora);
  const b = bonus(eu.pubs, eu.metasPost);
  const historico = eu.smarts.filter((m) => m.fechada);

  return (
    <div className="rounded-xl border bg-card p-5 space-y-4">
      <div className="flex justify-between">
        <div>
          <div className="font-display text-lg font-semibold">{p.nome}</div>
          <div className="text-sm text-muted-foreground">{FUNCOES[p.funcao]}</div>
        </div>
        {!s && <Badge variant="outline">Sem meta ativa</Badge>}
      </div>
      {s && (
        <div>
          <div className="flex justify-between text-sm"><span>Meta principal até {dataPt(s.fim)}</span><span className="font-semibold">{feito}/{s.alvo} {METRICAS[s.metrica].toLowerCase()}</span></div>
          <Progress value={Math.min(100, (feito / s.alvo) * 100)} className="mt-1 h-2" />
        </div>
      )}
      <div className="grid grid-cols-4 gap-2 text-center text-sm">
        <div><div className="font-display text-xl font-bold">{eu.pubs.length}</div>posts</div>
        <div><div className="font-display text-xl font-bold">{ok}/{fechadasPosts.length}</div>atingiram</div>
        <div><div className={`font-display text-xl font-bold ${f.length ? "text-destructive" : ""}`}>{f.length}</div>faltas (mês)</div>
        <div><div className="font-display text-xl font-bold text-success">{b.length}</div>bónus</div>
      </div>
      {f.length > 0 && <p className="text-xs text-destructive">Sem publicação: {f.map(dataPt).join(", ")}</p>}
      {eu.ausencias.filter((a) => a.dia >= inicioMes).map((a) => (
        <p key={a.id} className="text-xs text-muted-foreground">Ausência {dataPt(a.dia)}: {a.motivo}</p>
      ))}
      {historico.length > 0 && (
        <div className="border-t pt-3 space-y-1">
          <div className="text-xs font-semibold text-muted-foreground">Metas principais terminadas</div>
          {historico.map((m) => {
            const atingida = (m.resultado ?? 0) >= m.alvo;
            return (
              <div key={m.id} className="flex justify-between text-sm">
                <span>{dataPt(m.inicio)}–{dataPt(m.fim)} · {m.alvo} {METRICAS[m.metrica].toLowerCase()}</span>
                <span className={atingida ? "text-success font-semibold" : "text-destructive font-semibold"}>{m.resultado} {atingida ? "✓ atingida" : "✗ não atingida"}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
