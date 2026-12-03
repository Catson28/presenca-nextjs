"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { authClient } from "@/lib/auth-client";
import { gerenteExiste } from "@/actions/app";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { authErrorMessage } from "@/lib/auth-flow";
import { FUNCOES } from "./funcoes";

type Modo = "entrar" | "criar" | "gerente";

export function AuthScreen() {
  const [modo, setModo] = useState<Modo>("entrar");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [confirmar, setConfirmar] = useState("");
  const [nome, setNome] = useState("");
  const [funcao, setFuncao] = useState("conteudo");
  const [busy, setBusy] = useState(false);
  const [enviadoPara, setEnviadoPara] = useState<string | null>(null);
  const [espera, setEspera] = useState(0);
  const [semGerente, setSemGerente] = useState(false);
  const router = useRouter();

  // O acesso à "configuração inicial" só aparece enquanto ainda não existir gerente.
  useEffect(() => {
    void gerenteExiste().then((existe) => setSemGerente(!existe));
  }, []);

  useEffect(() => {
    if (espera <= 0) return;
    const t = setTimeout(() => setEspera((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [espera]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      if (modo === "entrar") {
        const { error } = await authClient.signIn.email({ email: email.trim(), password: senha });
        if (error) {
          // Conta por confirmar: reenviamos o link de confirmação.
          if (error.code === "EMAIL_NOT_VERIFIED") {
            await authClient.sendVerificationEmail({ email: email.trim(), callbackURL: "/new-verification" });
          }
          throw error;
        }
        router.refresh(); // o servidor decide: pedir o código 2FA ou mostrar o painel
        return;
      }
      if (senha !== confirmar) return void toast.error("As palavras-passe não coincidem.");
      // O servidor decide a função: gerente só se o email for o de GERENTE_EMAIL e ainda não houver gerente.
      const { data, error } = await authClient.signUp.email({
        name: nome.trim(),
        email: email.trim(),
        password: senha,
        funcao: modo === "criar" ? funcao : "conteudo",
        callbackURL: "/new-verification",
      });
      if (error) throw error;
      if (data?.token) {
        router.refresh();
      } else {
        setEnviadoPara(email.trim());
        setEspera(60);
      }
    } catch (err) {
      toast.error(authErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function reenviar() {
    if (!enviadoPara) return;
    const { error } = await authClient.sendVerificationEmail({ email: enviadoPara, callbackURL: "/new-verification" });
    if (error) return void toast.error(authErrorMessage(error));
    toast.success("Email reenviado.");
    setEspera(60);
  }

  const titulo = modo === "entrar" ? "Entrar" : modo === "gerente" ? "Criar gerente" : "Criar conta";

  return (
    <div className="min-h-screen grid md:grid-cols-2">
      <div className="hidden md:flex flex-col justify-between bg-sidebar text-sidebar-foreground p-12">
        <div className="font-display text-2xl font-bold">Presença<span className="text-sidebar-primary">.</span></div>
        <div>
          <h1 className="font-display text-5xl font-bold leading-tight">
            Cada publicação<br />conta. Cada meta<br />é <span className="text-sidebar-primary">visível</span>.
          </h1>
          <p className="mt-6 max-w-sm opacity-70">
            O designer, o produtor de conteúdo, o vídeo e as lives registam o link do que publicam. O gerente vê se as metas estão a ser cumpridas.
          </p>
        </div>
        <div className="text-sm opacity-50">Instagram · Facebook · TikTok · YouTube</div>
      </div>
      <div className="flex items-center justify-center p-6">
        {enviadoPara ? (
          <div className="w-full max-w-sm space-y-4">
            <h2 className="font-display text-3xl font-bold">Verifica o teu email</h2>
            <p className="text-sm text-muted-foreground">
              Enviámos um link de confirmação para <span className="text-foreground">{enviadoPara}</span>. Abre-o para ativar a conta.
            </p>
            <Button type="button" variant="outline" className="w-full" disabled={espera > 0} onClick={() => void reenviar()}>
              {espera > 0 ? `Reenviar email (${espera}s)` : "Reenviar email"}
            </Button>
            <button type="button" className="text-sm text-muted-foreground underline" onClick={() => { setEnviadoPara(null); setModo("entrar"); }}>
              Voltar a entrar
            </button>
          </div>
        ) : (
          <form onSubmit={submit} className="w-full max-w-sm space-y-4">
            <h2 className="font-display text-3xl font-bold">{titulo}</h2>
            {modo !== "entrar" && (
              <>
                <div className="space-y-1.5"><Label htmlFor="nome">Nome</Label><Input id="nome" required maxLength={120} autoComplete="name" value={nome} onChange={(e) => setNome(e.target.value)} /></div>
                {modo === "criar" ? (
                  <div className="space-y-1.5">
                    <Label>A tua função</Label>
                    <Select value={funcao} onValueChange={setFuncao}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {Object.entries(FUNCOES).filter(([k]) => k !== "gerente").map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">Usa o email definido em GERENTE_EMAIL (na Vercel). Essa conta será o gerente da equipa.</p>
                )}
              </>
            )}
            <div className="space-y-1.5"><Label htmlFor="email">Email</Label><Input id="email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="senha">Palavra-passe</Label>
                {modo === "entrar" && <Link href="/reset" className="text-xs text-muted-foreground hover:text-foreground">Esqueceste-te?</Link>}
              </div>
              <Input id="senha" type="password" required minLength={modo === "entrar" ? undefined : 8} autoComplete={modo === "entrar" ? "current-password" : "new-password"} value={senha} onChange={(e) => setSenha(e.target.value)} />
              {modo !== "entrar" && <p className="text-xs text-muted-foreground">Mínimo de 8 caracteres.</p>}
            </div>
            {modo !== "entrar" && (
              <div className="space-y-1.5"><Label htmlFor="confirmar">Confirmar palavra-passe</Label><Input id="confirmar" type="password" required minLength={8} autoComplete="new-password" value={confirmar} onChange={(e) => setConfirmar(e.target.value)} /></div>
            )}
            <Button className="w-full" disabled={busy}>{busy ? "Um momento…" : titulo}</Button>
            <div className="flex flex-col gap-2">
              <button type="button" className="text-left text-sm text-muted-foreground underline" onClick={() => setModo(modo === "entrar" ? "criar" : "entrar")}>
                {modo === "entrar" ? "Ainda não tens conta? Criar" : "Já tens conta? Entrar"}
              </button>
              {semGerente && modo !== "gerente" && (
                <button type="button" className="text-left text-sm text-muted-foreground underline" onClick={() => setModo("gerente")}>
                  Configuração inicial: criar o gerente
                </button>
              )}
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
