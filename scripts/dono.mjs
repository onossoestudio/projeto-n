import { readFileSync } from "node:fs";
import pg from "pg";
/** Conexão como dono do banco, só para instalar e restaurar. O app publicado nunca recebe DONO_URL. */
export async function conectar() {
  if (!process.env.DONO_URL) throw new Error("Falta DONO_URL em .env.local");
  const ca = process.env.BANCO_CA_ARQUIVO ? readFileSync(process.env.BANCO_CA_ARQUIVO, "utf8") : process.env.BANCO_CA?.replace(/\\n/g, "\n");
  const c = new pg.Client({ connectionString: process.env.DONO_URL, ssl: { rejectUnauthorized: true, ca } });
  await c.connect();
  return c;
}
