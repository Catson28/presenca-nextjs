"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { getSupabase } from "@/lib/supabase/client";
import { TwoFactorCodeForm } from "@/components/auth/TwoFactorCodeForm";
import { clearSecurityCache } from "@/lib/auth-flow";


/** Mostrado depois do login quando a conta tem verificação em dois passos ativa. */
export function TwoFactorScreen() {
  const queryClient = useQueryClient();
  const router = useRouter();
  // Código aceite: o servidor volta a avaliar a sessão e mostra o painel.
  const onVerified = () => router.refresh();
  async function cancelar() {
    await getSupabase().auth.signOut();
    clearSecurityCache();
    queryClient.clear();
    router.refresh();
  }

  return (
    <div className="min-h-screen grid place-items-center bg-background p-6">
      <div className="w-full max-w-sm space-y-6 rounded-xl border bg-card p-8">
        <div>
          <div className="font-display text-xl font-bold">Presença<span className="text-primary">.</span></div>
          <h1 className="mt-4 font-display text-2xl font-bold">Verificação em dois passos</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            Introduz o código de 6 dígitos que enviámos para o teu email. Vale 5 minutos.
          </p>
        </div>
        {/* sendOnMount: o servidor ignora o pedido se já enviou um código há poucos segundos */}
        <TwoFactorCodeForm purpose="login" sendOnMount onVerified={onVerified} onCancel={() => void cancelar()} cancelLabel="Sair" />
      </div>
    </div>
  );
}
