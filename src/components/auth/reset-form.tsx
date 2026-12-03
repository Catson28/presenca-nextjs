"use client";

import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { getSupabase } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AuthLayout, linkClass } from "@/components/auth/AuthLayout";
import { authErrorMessage } from "@/lib/auth-flow";

export function ResetForm() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const { error } = await getSupabase().auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/new-password`,
      });
      // Só mostramos erros de limite/rede. Nunca revelamos se o email existe.
      if (error && /rate|too many|network|fetch/i.test(error.message)) throw error;
      setDone(true);
    } catch (err) {
      toast.error(authErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <AuthLayout
        title="Verifica o teu email"
        description="Se existir uma conta com esse email, enviámos um link para definires uma nova palavra-passe."
        footer={<Link href="/" className={linkClass}>Voltar a entrar</Link>}
      >
        <p className="text-xs text-muted-foreground">Não chegou? Vê o spam ou tenta de novo dentro de uns minutos.</p>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Recuperar palavra-passe"
      description="Indica o email da tua conta e enviamos um link para criares uma nova palavra-passe."
      footer={<Link href="/" className={linkClass}>Voltar a entrar</Link>}
    >
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="email">Email</Label>
          <Input id="email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <Button type="submit" className="w-full" disabled={busy}>{busy ? "A enviar…" : "Enviar link"}</Button>
      </form>
    </AuthLayout>
  );
}
