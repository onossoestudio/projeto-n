/** Aplica no banco publicado as migrações que faltam, uma transação para cada. Com SERVIDOR_SENHA, liga também o login restrito do app. */
import { readFileSync, readdirSync } from "node:fs";
import { conectar } from "./dono.mjs";
const pasta = new URL("../src/db/migracoes/", import.meta.url), c = await conectar();
try {
  await c.query("create schema if not exists controle; create table if not exists controle.migracao (nome text primary key, em timestamptz default now()); revoke all on schema controle from public");
  const feitas = new Set((await c.query("select nome from controle.migracao")).rows.map((l) => l.nome));
  for (const nome of readdirSync(pasta).filter((n) => n.endsWith(".sql")).sort()) {
    if (feitas.has(nome)) continue;
    try { await c.query("begin"); await c.query(readFileSync(new URL(nome, pasta), "utf8")); await c.query("insert into controle.migracao (nome) values ($1)", [nome]); await c.query("commit"); console.log("aplicada", nome); }
    catch (e) { await c.query("rollback"); throw new Error(`${nome}: ${e.message}`); }
  }
  if (process.env.SERVIDOR_SENHA) { await c.query(`alter role app_servidor login password ${c.escapeLiteral(process.env.SERVIDOR_SENHA)}`); console.log("login do app ligado"); }
} finally { await c.end(); }
