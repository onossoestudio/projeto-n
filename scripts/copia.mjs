/**
 * Cópia de segurança pelo computador. As variáveis vêm de .env.local.
 *   npm run copia -- ligar-drive            pede a permissão do Google (uma vez) e guarda GOOGLE_RENOVACAO
 *   npm run copia -- abrir <arquivo.pnc>    decifra ao lado do original
 *   npm run copia -- restaurar <banco.pnc>  devolve a cópia a um banco VAZIO, em DONO_URL
 */
import { execFile } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { abrirCofre, chaveDe } from "../src/nucleo/cofre.ts";

const [oque, arquivo] = process.argv.slice(2), ENV = ".env.local", e = process.env;
if (oque === "ligar-drive") {
  if (!e.GOOGLE_CLIENTE_ID || !e.GOOGLE_CLIENTE_SEGREDO) throw new Error("Faltam GOOGLE_CLIENTE_ID e GOOGLE_CLIENTE_SEGREDO em .env.local");
  const volta = "http://127.0.0.1:3190", estado = randomBytes(16).toString("hex"), prova = randomBytes(32).toString("base64url");
  const pedido = `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({ client_id: e.GOOGLE_CLIENTE_ID, redirect_uri: volta, response_type: "code", scope: "https://www.googleapis.com/auth/drive.file", access_type: "offline", prompt: "consent", state: estado, code_challenge: createHash("sha256").update(prova).digest("base64url"), code_challenge_method: "S256" })}`;
  const s = createServer(async (q, r) => {
    const u = new URL(q.url, volta), codigo = u.searchParams.get("code");
    if (u.searchParams.get("state") !== estado || !codigo) return void r.writeHead(400).end("Pedido recusado.");
    const t = await (await fetch("https://oauth2.googleapis.com/token", { method: "POST", body: new URLSearchParams({ code: codigo, client_id: e.GOOGLE_CLIENTE_ID, client_secret: e.GOOGLE_CLIENTE_SEGREDO, redirect_uri: volta, grant_type: "authorization_code", code_verifier: prova }) })).json();
    r.writeHead(200, { "content-type": "text/plain; charset=utf-8" }).end(t.refresh_token ? "Drive ligado. Pode fechar esta aba." : "O Google não devolveu a permissão. Tente de novo.");
    if (t.refresh_token) { writeFileSync(ENV, `${readFileSync(ENV, "utf8").replace(/^GOOGLE_RENOVACAO=.*\n?/m, "").trimEnd()}\nGOOGLE_RENOVACAO=${t.refresh_token}\n`, { mode: 0o600 }); console.log("Drive ligado."); }
    s.close(); s.closeAllConnections();
  }).listen(3190, "127.0.0.1", () => { console.log("Abra para autorizar:\n" + pedido); if (!e.SEM_NAVEGADOR) execFile("open", [pedido], () => {}); });
} else if (oque === "abrir" && arquivo) {
  const saida = arquivo.replace(/\.pnc$/, "") + (/banco-/.test(arquivo) ? ".json" : ".aberto");
  writeFileSync(saida, abrirCofre(chaveDe(e.COPIA_CHAVE), readFileSync(arquivo)), { mode: 0o600, flag: "wx" });
  console.log("Aberta em", saida, "\nEste arquivo tem dados de saúde sem proteção. Apague quando terminar.");
} else if (oque === "restaurar" && arquivo) {
  const { restaurar } = await import("../src/db/restaurar.ts"), { conectar } = await import("./dono.mjs"), c = await conectar();
  try { await c.query("begin"); const n = await restaurar(c, JSON.parse(abrirCofre(chaveDe(e.COPIA_CHAVE), readFileSync(arquivo)).toString("utf8"))); await c.query("commit"); console.log(n, "linhas devolvidas."); }
  catch (x) { await c.query("rollback"); throw x; } finally { await c.end(); }
} else { console.log("Use: ligar-drive, abrir <arquivo> ou restaurar <arquivo>"); process.exitCode = 1; }
