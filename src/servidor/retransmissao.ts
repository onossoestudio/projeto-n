import "server-only";
import { createHmac, randomBytes } from "node:crypto";

type Servidor = { urls: string | string[]; username?: string; credential?: string };
const HORAS = 4;
/** Quando a rede não deixa um aparelho falar direto com o outro, o vídeo passa por um servidor de retransmissão.
 *  Ele só vê dados cifrados. A senha dura 4 horas e é criada aqui: a chave principal nunca vai ao navegador. */
export const retransmissaoLigada = () => {
  const e = process.env;
  return e.TURN_CLOUDFLARE_ID && e.TURN_CLOUDFLARE_CHAVE ? "Cloudflare" : e.TURN_ENDERECOS && e.TURN_SEGREDO ? "próprio" : e.SERVIDORES_CHAMADA ? "fixo" : null;
};
/** Senha temporária no padrão aceito pelo coturn (use-auth-secret). */
export function senhaTemporaria(segredo: string, agora = Date.now()) {
  const username = `${Math.floor(agora / 1000) + HORAS * 3600}:${randomBytes(6).toString("hex")}`;
  return { username, credential: createHmac("sha1", segredo).update(username).digest("base64") };
}
export async function servidoresChamada(): Promise<Servidor[]> {
  const e = process.env, tipo = retransmissaoLigada();
  try {
    if (tipo === "Cloudflare") {
      const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(e.TURN_CLOUDFLARE_ID!)}/credentials/generate-ice-servers`, { method: "POST", signal: AbortSignal.timeout(8000), cache: "no-store",
        headers: { authorization: `Bearer ${e.TURN_CLOUDFLARE_CHAVE}`, "content-type": "application/json" }, body: JSON.stringify({ ttl: HORAS * 3600 }) });
      if (!r.ok) throw new Error(String(r.status));
      const l = ((await r.json()) as { iceServers?: Servidor | Servidor[] }).iceServers ?? [];
      // Navegadores recusam a porta 53 e esperam à toa por ela.
      return (Array.isArray(l) ? l : [l]).map((s) => ({ ...s, urls: [s.urls].flat().filter((u) => !u.includes(":53?") && !u.endsWith(":53")) })).filter((s) => s.urls.length);
    }
    if (tipo === "próprio") return [{ urls: e.TURN_ENDERECOS!.split(",").map((u) => u.trim()).filter((u) => /^(turns?|stuns?):/.test(u)), ...senhaTemporaria(e.TURN_SEGREDO!) }];
    return tipo ? (JSON.parse(e.SERVIDORES_CHAMADA!) as Servidor[]) : [];
  } catch (x) { console.error("falha na retransmissão", (x as Error).message.slice(0, 40)); return []; }
}
