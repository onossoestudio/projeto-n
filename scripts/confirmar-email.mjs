/** Confirma à mão o e-mail de uma conta, enquanto não há provedor de e-mail. Uso: npm run confirmar -- pessoa@exemplo.com */
import { conectar } from "./dono.mjs";
const email = process.argv[2]?.trim().toLowerCase();
if (!email) throw new Error("Diga o e-mail da conta.");
const c = await conectar();
try { console.log((await c.query("update identidade.usuario set email_verified = true, updated_at = now() where lower(email) = $1", [email])).rowCount ? "E-mail confirmado. A pessoa já pode entrar." : "Nenhuma conta com esse e-mail."); }
finally { await c.end(); }
