// Cria três contas fictícias no servidor local e guarda o acesso em .dados/contas-teste.json.
// Uso, com o servidor aberto: node scripts/contas-teste.mjs
import { createHmac, randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";

const BASE = "http://localhost:3100";
export function totp(segredo, agora = Date.now()) {
  const letras = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const bits = [...segredo.replace(/=+$/, "")].map((c) => letras.indexOf(c).toString(2).padStart(5, "0")).join("");
  const chave = Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)));
  const n = Buffer.alloc(8);
  n.writeBigUInt64BE(BigInt(Math.floor(agora / 30000)));
  const h = createHmac("sha1", chave).update(n).digest();
  const i = h[19] & 15;
  return String((h.readUInt32BE(i) & 0x7fffffff) % 1e6).padStart(6, "0");
}
const pote = () => {
  const c = new Map();
  return {
    async pedir(rota, corpo) {
      const r = await fetch(rota.startsWith("http") ? rota : BASE + rota, {
        method: corpo ? "POST" : "GET", redirect: "manual",
        headers: { origin: BASE, "content-type": "application/json", cookie: [...c].map(([k, v]) => `${k}=${v}`).join("; ") },
        body: corpo && JSON.stringify(corpo),
      });
      for (const s of r.headers.getSetCookie()) { const [k, ...v] = s.split(";")[0].split("="); c.set(k, v.join("=")); }
      return r;
    },
  };
};
const falhar = async (r, onde) => { if (r.status >= 400) throw new Error(`${onde}: ${r.status} ${await r.text()}`); return r; };

if (process.argv[1]?.endsWith("contas-teste.mjs")) {
  const contas = [];
  for (const [nome, email] of [["Nina Teste", "nutri@teste.test"], ["Sara Teste", "secretaria@teste.test"], ["Elisa Teste", "estagiaria@teste.test"]]) {
    const senha = randomBytes(12).toString("base64url"), p = pote();
    await falhar(await p.pedir("/api/auth/sign-up/email", { name: nome, email, password: senha, callbackURL: "/entrar" }), "criar");
    const caixa = ".dados/caixa-de-entrada";
    const carta = readdirSync(caixa).sort().reverse().map((a) => readFileSync(`${caixa}/${a}`, "utf8")).find((t) => t.includes(email));
    const link = carta.match(/http:\/\/localhost:3100\/\S+/)[0];
    const antes = await p.pedir("/api/auth/sign-in/email", { email, password: senha });
    if (antes.status !== 403) throw new Error("entrou sem confirmar o e-mail");
    await falhar(await p.pedir(link), "confirmar");
    await falhar(await p.pedir("/api/auth/sign-in/email", { email, password: senha }), "entrar");
    const r = await (await falhar(await p.pedir("/api/auth/two-factor/enable", { password: senha }), "ligar")).json();
    const segredo = new URL(r.totpURI).searchParams.get("secret");
    await falhar(await p.pedir("/api/auth/two-factor/verify-totp", { code: totp(segredo) }), "código");
    contas.push({ nome, email, senha, segredo });
  }
  mkdirSync(".dados", { recursive: true });
  writeFileSync(".dados/contas-teste.json", JSON.stringify(contas, null, 2), { mode: 0o600 });
  console.log("Três contas criadas. Acesso em .dados/contas-teste.json");
}
