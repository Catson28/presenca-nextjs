"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { REGEXP_ONLY_DIGITS } from "input-otp";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { clearSecurityCache, sendTwoFactorCode, verifyTwoFactorCode } from "@/lib/auth-flow";
import type { TwoFactorPurpose } from "@/schemas";

type Props = {
  purpose: TwoFactorPurpose;
  /** Pede um código assim que o formulário abre (o servidor ignora se acabou de enviar um). */
  sendOnMount?: boolean;
  onVerified: () => void | Promise<void>;
  onCancel?: () => void;
  cancelLabel?: string;
  submitLabel?: string;
};

const COOLDOWN_S = 30;

export function TwoFactorCodeForm({ purpose, sendOnMount = false, onVerified, onCancel, cancelLabel = "Cancelar", submitLabel = "Confirmar" }: Props) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const sentOnMount = useRef(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const send = useCallback(
    async (silent: boolean) => {
      setError(null);
      try {
        const r = await sendTwoFactorCode(purpose);
        if (r.ok) {
          setCooldown(COOLDOWN_S);
          toast.success("Enviámos um código de 6 dígitos para o teu email.");
        } else if (r.retryAfter) {
          // já foi enviado há pouco: apenas mostramos o tempo de espera
          setCooldown(r.retryAfter);
          if (!silent) setError(r.error);
        } else {
          setError(r.error);
        }
      } catch {
        setError("Não foi possível enviar o código. Tenta novamente.");
      }
    },
    [purpose],
  );

  useEffect(() => {
    if (sendOnMount && !sentOnMount.current) {
      sentOnMount.current = true;
      void send(true);
    }
  }, [sendOnMount, send]);

  async function verify(value: string) {
    if (value.length !== 6 || busy) return;
    setBusy(true);
    setError(null);
    try {
      const r = await verifyTwoFactorCode(purpose, value);
      if (!r.ok) {
        setError(r.error);
        setCode("");
        return;
      }
      clearSecurityCache();
      await onVerified();
    } catch {
      setError("Não foi possível validar o código. Tenta novamente.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void verify(code);
      }}
      className="space-y-5"
    >
      <div className="flex justify-center">
        <InputOTP
          maxLength={6}
          pattern={REGEXP_ONLY_DIGITS}
          inputMode="numeric"
          autoComplete="one-time-code"
          autoFocus
          value={code}
          onChange={setCode}
          onComplete={(v) => void verify(v)}
          disabled={busy}
          aria-label="Código de 6 dígitos"
        >
          <InputOTPGroup>
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <InputOTPSlot key={i} index={i} className="h-11 w-11 text-base" />
            ))}
          </InputOTPGroup>
        </InputOTP>
      </div>

      {error && <p role="alert" className="text-center text-sm text-destructive">{error}</p>}

      <Button type="submit" className="w-full" disabled={busy || code.length !== 6}>
        {busy ? "A validar…" : submitLabel}
      </Button>

      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <button type="button" disabled={busy || cooldown > 0} onClick={() => void send(false)} className="font-mono hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50">
          {cooldown > 0 ? `Reenviar código (${cooldown}s)` : "Reenviar código"}
        </button>
        {onCancel && (
          <button type="button" disabled={busy} onClick={onCancel} className="font-mono hover:text-foreground">
            {cancelLabel}
          </button>
        )}
      </div>
    </form>
  );
}
