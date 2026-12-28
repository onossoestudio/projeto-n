"use client";
import { twoFactorClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

export const conta = createAuthClient({ plugins: [twoFactorClient()] });

const TEXTOS: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: "E-mail ou senha não conferem.",
  EMAIL_NOT_VERIFIED: "Confirme seu e-mail pelo link que enviamos.",
  PASSWORD_TOO_SHORT: "Use uma senha com pelo menos 12 caracteres.",
  PASSWORD_COMPROMISED: "Essa senha apareceu em vazamentos. Escolha outra.",
  INVALID_CODE: "Código incorreto. Confira o aplicativo e tente de novo.",
  INVALID_BACKUP_CODE: "Código de reserva incorreto ou já usado.",
  INVALID_TWO_FACTOR_COOKIE: "O tempo acabou. Entre de novo com e-mail e senha.",
  INVALID_TOKEN: "Este link venceu ou já foi usado. Peça outro.",
  INVALID_PASSWORD: "Senha incorreta.",
};
export function explicar(e: { code?: string; status?: number } | null | undefined) {
  if (!e) return "";
  if (e.status === 429) return "Muitas tentativas. Aguarde alguns minutos.";
  return TEXTOS[e.code ?? ""] ?? "Não foi possível continuar. Tente de novo.";
}
