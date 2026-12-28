import { bigint, boolean, integer, pgSchema, text, timestamp } from "drizzle-orm/pg-core";

const identidade = pgSchema("identidade");
const quando = (nome: string) => timestamp(nome, { withTimezone: true });

export const user = identidade.table("usuario", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull(),
  emailVerified: boolean("email_verified").notNull(),
  image: text("image"),
  twoFactorEnabled: boolean("two_factor_enabled"),
  createdAt: quando("created_at").notNull(),
  updatedAt: quando("updated_at").notNull(),
});
export const session = identidade.table("sessao", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  token: text("token").notNull(),
  expiresAt: quando("expires_at").notNull(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  createdAt: quando("created_at").notNull(),
  updatedAt: quando("updated_at").notNull(),
});
export const account = identidade.table("conta", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: quando("access_token_expires_at"),
  refreshTokenExpiresAt: quando("refresh_token_expires_at"),
  scope: text("scope"),
  password: text("password"),
  createdAt: quando("created_at").notNull(),
  updatedAt: quando("updated_at").notNull(),
});
export const verification = identidade.table("verificacao", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: quando("expires_at").notNull(),
  createdAt: quando("created_at").notNull(),
  updatedAt: quando("updated_at").notNull(),
});
export const twoFactor = identidade.table("segundo_fator", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  secret: text("secret").notNull(),
  backupCodes: text("backup_codes").notNull(),
  verified: boolean("verified"),
  failedVerificationCount: integer("failed_verification_count"),
  lockedUntil: quando("locked_until"),
});
export const rateLimit = identidade.table("limite", {
  id: text("id").primaryKey(),
  key: text("key").notNull(),
  count: integer("count").notNull(),
  lastRequest: bigint("last_request", { mode: "number" }).notNull(),
});
