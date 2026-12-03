"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { authClient } from "@/lib/auth-client";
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

  const [token, setToken] = useState<string | null>(null);

  // O link do email passa por /api/auth/reset-password/… e chega aqui com ?token=… (ou ?error=…).
  useEffect(() => {
    const urlError = readAuthUrlError();
    if (urlError) {
      setMessage(urlError);
      setState("invalid");
      return;
    }
    const t = new URLSearchParams(window.location.search).get("token");
    if (t) {
      setToken(t);
      setState("ready");
    } else {
      setState("invalid");
    }
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < 8) return void toast.error("A palavra-passe deve ter pelo menos 8 caracteres.");
    if (password !== confirm) return void toast.error("As palavras-passe não coincidem.");
    setBusy(true);
    try {
      if (!token) throw new Error("INVALID_TOKEN");
      // O servidor termina todas as sessões (revokeSessionsOnPasswordReset) e pede novo login.
      const { error } = await authClient.resetPassword({ newPassword: password, token });
      if (error) throw error;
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
