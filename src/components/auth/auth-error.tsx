"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { AuthLayout } from "@/components/auth/AuthLayout";
import { readAuthUrlError } from "@/lib/auth-flow";

export function AuthError({ message }: { message?: string }) {
  const [urlError, setUrlError] = useState<string | null>(null);
  useEffect(() => setUrlError(readAuthUrlError()), []);

  return (
    <AuthLayout title="Algo correu mal" description={urlError ?? message ?? "Não foi possível concluir a autenticação."}>
      <Button asChild className="w-full"><Link href="/">Voltar ao início</Link></Button>
    </AuthLayout>
  );
}
