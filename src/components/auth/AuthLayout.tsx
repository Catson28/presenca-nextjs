"use client";

import Link from "next/link";
import type { ReactNode } from "react";

type Props = { title: string; description?: ReactNode; children: ReactNode; footer?: ReactNode };

/** Cartão centrado para as páginas fora da app (recuperar palavra-passe, confirmar email, erro). */
export function AuthLayout({ title, description, children, footer }: Props) {
  return (
    <div className="min-h-screen grid place-items-center bg-background p-6">
      <div className="w-full max-w-sm space-y-6 rounded-xl border bg-card p-8">
        <div>
          <Link href="/" className="font-display text-xl font-bold">Presença<span className="text-primary">.</span></Link>
          <h1 className="mt-4 font-display text-2xl font-bold">{title}</h1>
          {description && <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{description}</p>}
        </div>
        {children}
        {footer && <div className="space-y-2 border-t pt-4 text-center text-sm text-muted-foreground">{footer}</div>}
      </div>
    </div>
  );
}

export const linkClass = "text-foreground underline underline-offset-4";
