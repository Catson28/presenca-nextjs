"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { getSupabase } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { AuthLayout, linkClass } from "@/components/auth/AuthLayout";
import { readAuthUrlError } from "@/lib/auth-flow";

export function NewVerificationForm() {
  const router = useRouter();
  const [status, setStatus] = useState<"checking" | "signed-in" | "confirmed" | "error">("checking");
  const [message, setMessage] = useState("");

  useEffect(() => {
    const urlError = readAuthUrlError();
    if (urlError) {
      setMessage(urlError);
      setStatus("error");
      return;
    }
    let active = true;
    // getSession() só resolve depois de o Supabase processar o link de confirmação.
    getSupabase().auth.getSession().then(({ data }) => {
      if (!active) return;
      // Sem sessão (ex.: link aberto noutro dispositivo) o email pode ter ficado confirmado na mesma.
      setStatus(data.session ? "signed-in" : "confirmed");
    });
    return () => {
      active = false;
    };
  }, []);

  if (status === "checking") {
    return <AuthLayout title="A confirmar o email…"><p className="text-sm text-muted-foreground">Só um instante.</p></AuthLayout>;
  }

  if (status === "error") {
    return (
      <AuthLayout title="Não foi possível confirmar" description={message} footer={<Link href="/" className={linkClass}>Voltar a entrar</Link>}>
        <Button asChild className="w-full"><Link href="/">Criar conta de novo</Link></Button>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Email confirmado"
      description={status === "signed-in" ? "A tua conta está ativa." : "Se o email foi confirmado, já podes entrar com a tua palavra-passe."}
    >
      {/* A página inicial decide sozinha se falta o código 2FA antes de mostrar a app. */}
      <Button className="w-full" onClick={() => { router.push("/"); router.refresh(); }}>{status === "signed-in" ? "Continuar" : "Entrar"}</Button>
    </AuthLayout>
  );
}
