import { z } from "zod";

// Validação partilhada entre o browser e as rotas /api (como no projecto de referência).

export const TwoFactorPurposeSchema = z.enum(["login", "enable", "disable"]);
export type TwoFactorPurpose = z.infer<typeof TwoFactorPurposeSchema>;

export const SendCodeSchema = z.object({ purpose: TwoFactorPurposeSchema });

export const VerifyCodeSchema = z.object({
  purpose: TwoFactorPurposeSchema,
  code: z.string().regex(/^\d{6}$/, "O código tem 6 dígitos."),
});

export const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** Nº máximo de projectos em destaque na página inicial (igual ao limite da base de dados). */
export const MAX_FEATURED = 6;
