"use client";

import { useEffect, useState } from "react";
import { ShieldCheck, ShieldOff } from "lucide-react";
import { toast } from "sonner";
import { getSupabase } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TwoFactorCodeForm } from "@/components/auth/TwoFactorCodeForm";
import { loadSecurityState } from "@/lib/auth-flow";
import { useRecarregar } from "./shared";

type Props = { userId: string; email: string; nome: string };

/** Nome, verificação em dois passos e alteração de palavra-passe. */
export function Conta({ userId, email, nome }: Props) {
  const recarregar = useRecarregar();
  const [nomeEdit, setNomeEdit] = useState(nome);
  const [nomeGuardado, setNomeGuardado] = useState(nome);
  const [aGuardar, setAGuardar] = useState(false);
  const [doisPassos, setDoisPassos] = useState<boolean | undefined>(undefined);
  const [fluxo, setFluxo] = useState<"enable" | "disable" | null>(null);

  useEffect(() => {
    let ativo = true;
    loadSecurityState(true)
      .then((s) => ativo && setDoisPassos(s.twoFactorEnabled))
      .catch(() => ativo && toast.error("Não foi possível ler as definições de segurança."));
    return () => {
      ativo = false;
    };
  }, []);

  async function guardarNome(e: React.FormEvent) {
    e.preventDefault();
    setAGuardar(true);
    const { error } = await getSupabase().from("profiles").update({ full_name: nomeEdit.trim() }).eq("id", userId);
    setAGuardar(false);
    if (error) return toast.error("Não foi possível guardar o nome.");
    setNomeGuardado(nomeEdit.trim());
    toast.success("Nome guardado.");
    void recarregar();
  }

  async function aoAlterar(ativo: boolean) {
    setFluxo(null);
    setDoisPassos(ativo);
    await loadSecurityState(true);
    toast.success(ativo ? "Verificação em dois passos ativada." : "Verificação em dois passos desativada.");
  }

  async function alterarPalavraPasse() {
    const { error } = await getSupabase().auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/new-password` });
    if (error) toast.error("Não foi possível enviar o email. Tenta mais tarde.");
    else toast.success("Enviámos um link para o teu email.");
  }

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold">Conta</h1>
        <p className="text-sm text-muted-foreground">{email}</p>
      </div>

      <section className="space-y-4 rounded-xl border bg-card p-6">
        <h2 className="text-sm font-semibold">Perfil</h2>
        <form onSubmit={guardarNome} className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="nome">Nome</Label>
            <Input id="nome" maxLength={120} value={nomeEdit} onChange={(e) => setNomeEdit(e.target.value)} />
          </div>
          <Button size="sm" disabled={aGuardar || !nomeEdit.trim() || nomeEdit.trim() === nomeGuardado}>{aGuardar ? "A guardar…" : "Guardar"}</Button>
        </form>
      </section>

      <section className="space-y-4 rounded-xl border bg-card p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              {doisPassos ? <ShieldCheck className="size-4 text-success" /> : <ShieldOff className="size-4 text-muted-foreground" />}
              Verificação em dois passos
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {doisPassos === undefined
                ? "A carregar…"
                : doisPassos
                  ? "Ativa. Em cada início de sessão enviamos um código de 6 dígitos para o teu email."
                  : "Desativada. Ativa para pedir um código por email sempre que entrares."}
            </p>
          </div>
          {!fluxo && doisPassos !== undefined && (
            <Button variant={doisPassos ? "outline" : "default"} size="sm" onClick={() => setFluxo(doisPassos ? "disable" : "enable")}>
              {doisPassos ? "Desativar" : "Ativar"}
            </Button>
          )}
        </div>

        {fluxo && (
          <div className="space-y-4 border-t pt-4">
            <p className="text-sm text-muted-foreground">
              Enviámos um código para <span className="text-foreground">{email}</span>. Introduz-o para {fluxo === "enable" ? "ativar" : "desativar"}.
            </p>
            <TwoFactorCodeForm
              purpose={fluxo}
              sendOnMount
              submitLabel={fluxo === "enable" ? "Ativar" : "Desativar"}
              onVerified={() => aoAlterar(fluxo === "enable")}
              onCancel={() => setFluxo(null)}
            />
          </div>
        )}
      </section>

      <section className="space-y-2 rounded-xl border bg-card p-6">
        <h2 className="text-sm font-semibold">Palavra-passe</h2>
        <p className="text-sm text-muted-foreground">Para a alterar enviamos um link seguro para o teu email.</p>
        <Button variant="outline" size="sm" onClick={() => void alterarPalavraPasse()}>Alterar palavra-passe</Button>
      </section>
    </div>
  );
}
