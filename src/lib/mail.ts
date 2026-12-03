import "server-only";

// Envia email pela API REST do Resend (fetch, sem SDK). Só no servidor.

export type TwoFactorPurpose = "login" | "enable" | "disable";

type Email = { to: string; subject: string; html: string; text: string };

export async function sendEmail({ to, subject, html, text }: Email): Promise<void> {
  const apiKey = process.env["RESEND_API_KEY"];
  const from = process.env["RESEND_FROM"];
  if ((!apiKey || !from) && process.env.NODE_ENV !== "production") {
    // Em desenvolvimento, sem Resend: mostra o email no terminal para poderes testar.
    console.info(`[mail:dev] Para: ${to}\nAssunto: ${subject}\n${text}`);
    return;
  }
  if (!apiKey || !from) {
    console.error("[mail] RESEND_API_KEY / RESEND_FROM não configurados.");
    throw new Error("MAIL_NOT_CONFIGURED");
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to: [to], subject, html, text }),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    console.error("[mail] Resend respondeu", res.status, detail);
    throw new Error("MAIL_SEND_FAILED");
  }
}

const COPY: Record<TwoFactorPurpose, { subject: string; lead: string }> = {
  login: { subject: "O teu código de acesso", lead: "Usa este código para concluir o início de sessão:" },
  enable: { subject: "Ativar a verificação em dois passos", lead: "Usa este código para ativar a verificação em dois passos:" },
  disable: { subject: "Desativar a verificação em dois passos", lead: "Usa este código para desativar a verificação em dois passos:" },
};

/** `code` é sempre 6 dígitos gerados por nós, por isso é seguro inseri-lo no HTML. */
export function twoFactorEmail(code: string, purpose: TwoFactorPurpose): Omit<Email, "to"> {
  const { subject, lead } = COPY[purpose];
  const html = `<!doctype html><html><body style="margin:0;padding:24px;background:#f4f5f7;font-family:Arial,Helvetica,sans-serif;color:#111">
<div style="max-width:420px;margin:0 auto;background:#fff;border-radius:8px;padding:28px">
<p style="margin:0 0 16px;font-size:15px">${lead}</p>
<p style="margin:0 0 20px;font-size:34px;letter-spacing:8px;font-weight:700;font-family:'Courier New',monospace">${code}</p>
<p style="margin:0;font-size:13px;color:#555">O código expira em 5 minutos. Se não foste tu, ignora este email e considera alterar a tua palavra-passe.</p>
</div></body></html>`;
  const text = `${lead}\n\n${code}\n\nO código expira em 5 minutos. Se não foste tu, ignora este email.`;
  return { subject, html, text };
}

/** Email simples com um botão (confirmação de conta, nova palavra-passe). `url` é gerado pelo Better Auth. */
export function linkEmail(opts: { subject: string; lead: string; button: string; url: string; note: string }): Omit<Email, "to"> {
  const href = opts.url.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
  const html = `<!doctype html><html><body style="margin:0;padding:24px;background:#f4f5f7;font-family:Arial,Helvetica,sans-serif;color:#111">
<div style="max-width:420px;margin:0 auto;background:#fff;border-radius:8px;padding:28px">
<p style="margin:0 0 20px;font-size:15px">${opts.lead}</p>
<p style="margin:0 0 20px"><a href="${href}" style="display:inline-block;background:#111;color:#fff;text-decoration:none;padding:10px 18px;border-radius:6px;font-size:14px">${opts.button}</a></p>
<p style="margin:0;font-size:13px;color:#555">${opts.note}</p>
</div></body></html>`;
  const text = `${opts.lead}\n\n${opts.url}\n\n${opts.note}`;
  return { subject: opts.subject, html, text };
}
