"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { getSupabase } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AuthLayout, linkClass } from "@/components/auth/AuthLayout";
import { authErrorMessage, clearSecurityCache, readAuthUrlError } from "@/lib/auth-flow";

export function NewPasswordForm() {
  const router = useRouter();
  const [state, setState] = useState<"checking" | "ready" | "invalid">("checking");
  const [message, setMessage] = useState("Este link é inválido ou expirou.");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const urlError = readAuthUrlError();
    if (urlError) {
      setMessage(urlError);
      setState("invalid");
      return;
    }
    let active = true;
    const { data } = getSupabase().auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY" && active) setState("ready");
    });
    // getSession() só resolve depois de o Supabase processar o link do email.
    getSupabase().auth.getSession().then(({ data: s }) => {
      if (active && s.session) setState((cur) => (cur === "checking" ? "ready" : cur));
    });
    const timeout = setTimeout(() => active && setState((cur) => (cur === "checking" ? "invalid" : cur)), 5000);
    return () => {
      active = false;
      clearTimeout(timeout);
      data.subscription.unsubscribe();
    };
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < 8) return void toast.error("A palavra-passe deve ter pelo menos 8 caracteres.");
    if (password !== confirm) return void toast.error("As palavras-passe não coincidem.");
    setBusy(true);
    try {
      const { error } = await getSupabase().auth.updateUser({ password });
      if (error) throw error;
      // Termina as outras sessões e pede novo login com a palavra-passe nova.
      await getSupabase().auth.signOut({ scope: "others" });
      await getSupabase().auth.signOut({ scope: "local" });
      clearSecurityCache();
      toast.success("Palavra-passe alterada. Entra com a nova.");
      router.push("/");
      router.refresh();
    } catch (err) {
      toast.error(authErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (state === "checking") {
    return <AuthLayout title="A verificar o link…"><p className="text-sm text-muted-foreground">Só um instante.</p></AuthLayout>;
  }

  if (state === "invalid") {
    return (
      <AuthLayout title="Link inválido" description={message} footer={<Link href="/" className={linkClass}>Voltar a entrar</Link>}>
        <Button asChild className="w-full"><Link href="/reset">Pedir novo link</Link></Button>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Nova palavra-passe" description="Escolhe uma palavra-passe nova para a tua conta.">
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="password">Nova palavra-passe</Label>
          <Input id="password" type="password" required minLength={8} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          <p className="text-xs text-muted-foreground">Mínimo de 8 caracteres.</p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="confirm">Confirmar palavra-passe</Label>
          <Input id="confirm" type="password" required minLength={8} autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </div>
        <Button type="submit" className="w-full" disabled={busy}>{busy ? "A guardar…" : "Guardar"}</Button>
      </form>
    </AuthLayout>
  );
}
