import "server-only";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { betterAuth } from "better-auth";
import { haveIBeenPwned, twoFactor } from "better-auth/plugins";
import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import { drizzle as drizzleLocal } from "drizzle-orm/pglite";
import { banco } from "./banco";
import { enviarEmail } from "./email";
import * as tabelas from "./tabelas-login";

async function montar() {
  const segredo = process.env.BETTER_AUTH_SECRET;
  const url = process.env.APP_URL;
  if (!segredo || segredo.length < 32) throw new Error("BETTER_AUTH_SECRET ausente ou curto");
  if (!url) throw new Error("APP_URL ausente");
  const seguro = url.startsWith("https://");
  if (process.env.VERCEL && !seguro) throw new Error("APP_URL precisa usar https");

  const { cliente } = await banco();
  const db = cliente.tipo === "local"
    ? drizzleLocal(cliente.pglite, { schema: tabelas })
    : drizzlePg(cliente.pool, { schema: tabelas });

  return betterAuth({
    appName: "Nutri App",
    baseURL: url,
    secret: segredo,
    trustedOrigins: [url],
    telemetry: { enabled: false },
    database: drizzleAdapter(db, { provider: "pg", schema: tabelas }),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 12,
      maxPasswordLength: 128,
      requireEmailVerification: true,
      autoSignIn: false,
      revokeSessionsOnPasswordReset: true,
      resetPasswordTokenExpiresIn: 30 * 60,
      sendResetPassword: async ({ user, url: link }) => { await enviarEmail(user.email, "Criar nova senha", `Abra o link em até 30 minutos:\n${link}\n\nSe não foi você, ignore.`); },
    },
    emailVerification: {
      sendOnSignUp: true,
      expiresIn: 60 * 60,
      sendVerificationEmail: async ({ user, url: link }) => { await enviarEmail(user.email, "Confirme seu e-mail", `Abra o link em até 1 hora:\n${link}`); },
    },
    session: { expiresIn: 60 * 60 * 24 * 3, updateAge: 60 * 60 * 4, freshAge: 60 * 15, cookieCache: { enabled: false } },
    rateLimit: {
      enabled: true,
      storage: "database",
      window: 60,
      max: 60,
      customRules: {
        "/sign-in/email": { window: 300, max: 8 },
        "/sign-up/email": { window: 3600, max: 5 },
        "/request-password-reset": { window: 3600, max: 5 },
        "/send-verification-email": { window: 3600, max: 5 },
        "/two-factor/*": { window: 300, max: 10 },
        "/get-session": false,
      },
    },
    advanced: {
      useSecureCookies: seguro,
      // Nome antigo do app, mantido para não derrubar quem já está dentro.
      cookiePrefix: "projeton",
      defaultCookieAttributes: { httpOnly: true, sameSite: "lax", secure: seguro },
      ipAddress: { ipAddressHeaders: [process.env.VERCEL ? "x-vercel-forwarded-for" : "x-forwarded-for"] },
    },
    plugins: [
      twoFactor({ issuer: "Nutri App" }),
      ...(process.env.VERCEL ? [haveIBeenPwned({ customPasswordCompromisedMessage: "Essa senha apareceu em vazamentos. Escolha outra." })] : []),
    ],
  });
}

const guarda = globalThis as unknown as { __login?: ReturnType<typeof montar> };
export function login() {
  if (!guarda.__login) {
    guarda.__login = montar();
    guarda.__login.catch(() => (guarda.__login = undefined));
  }
  return guarda.__login;
}
