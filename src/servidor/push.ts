import "server-only";
import { createCipheriv, createECDH, createPrivateKey, hkdfSync, randomBytes, sign } from "node:crypto";
import { comoRotina } from "@/db/conexao";
import { banco } from "./banco";

/** Avisos no celular (Web Push). A chave é nossa e não depende de conta em lugar nenhum. */
const b64 = (b: Uint8Array | string) => Buffer.from(b as Uint8Array).toString("base64url"), de = (t: string) => Buffer.from(t, "base64url");
export const chavePublicaPush = () => (process.env.VAPID_PUBLICA && process.env.VAPID_PRIVADA ? process.env.VAPID_PUBLICA : null);
/** A mesma lista do banco. Conferida de novo aqui: o servidor nunca chama endereço fora dela. */
const HOSTS = /^(fcm\.googleapis\.com|([a-z0-9-]+\.)?push\.apple\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.notify\.windows\.com)$/;
export const hostAceito = (u: string) => { try { const x = new URL(u); return x.protocol === "https:" && !x.username && !x.port && HOSTS.test(x.hostname); } catch { return false; } };

/** Cifra do RFC 8291: nem o serviço de aviso do celular lê o texto. */
export function cifrar(texto: string, chave: string, segredo: string, fixo?: { privada: Buffer; sal: Buffer }) {
  const e = createECDH("prime256v1"); if (fixo) e.setPrivateKey(fixo.privada); else e.generateKeys();
  const dele = de(chave), meu = e.getPublicKey(), sal = fixo?.sal ?? randomBytes(16);
  const h = (ikm: Uint8Array, s: Uint8Array, info: Uint8Array, n: number) => Buffer.from(hkdfSync("sha256", ikm, s, info, n));
  const ikm = h(e.computeSecret(dele), de(segredo), Buffer.concat([Buffer.from("WebPush: info\0"), dele, meu]), 32);
  const c = createCipheriv("aes-128-gcm", h(ikm, sal, Buffer.from("Content-Encoding: aes128gcm\0"), 16), h(ikm, sal, Buffer.from("Content-Encoding: nonce\0"), 12));
  const corpo = Buffer.concat([c.update(Buffer.concat([Buffer.from(texto), Buffer.from([2])])), c.final(), c.getAuthTag()]);
  return Buffer.concat([sal, Buffer.from([0, 0, 16, 0, meu.length]), meu, corpo]);
}
/** Identifica o servidor para o serviço de aviso. Vale 12 horas e só para aquele endereço. */
export function credencial(origem: string, publica: string, privada: string, contato: string, agora = Date.now()) {
  const p = de(publica), chave = createPrivateKey({ format: "jwk", key: { kty: "EC", crv: "P-256", x: b64(p.subarray(1, 33)), y: b64(p.subarray(33, 65)), d: privada } });
  const t = `${b64(JSON.stringify({ typ: "JWT", alg: "ES256" }))}.${b64(JSON.stringify({ aud: origem, exp: Math.floor(agora / 1000) + 43200, sub: contato }))}`;
  return `vapid t=${t}.${b64(sign("sha256", Buffer.from(t), { key: chave, dsaEncoding: "ieee-p1363" }))}, k=${publica}`;
}
type Saida = { endereco: string; chave_publica: string; segredo: string; tipo: string; texto: string; rota: string };
async function enviar(a: Saida): Promise<"certo" | "morta" | "falhou"> {
  if (!hostAceito(a.endereco)) return "morta";
  const { VAPID_PUBLICA, VAPID_PRIVADA, VAPID_CONTATO, APP_URL } = process.env;
  const r = await fetch(a.endereco, { method: "POST", redirect: "error", cache: "no-store", signal: AbortSignal.timeout(10_000), body: cifrar(JSON.stringify({ t: a.texto, r: a.rota, g: a.tipo }), a.chave_publica, a.segredo) as BodyInit,
    headers: { authorization: credencial(new URL(a.endereco).origin, VAPID_PUBLICA!, VAPID_PRIVADA!, VAPID_CONTATO || APP_URL!), "content-encoding": "aes128gcm", "content-type": "application/octet-stream", ttl: a.tipo === "agua" || a.tipo === "refeicao" ? "900" : "43200", urgency: "normal" } });
  return r.ok ? "certo" : r.status === 404 || r.status === 410 ? "morta" : "falhou";
}
/** Manda o que está esperando. Pode ser chamada a qualquer hora: cada aviso é reservado antes de sair. */
export async function despachar(): Promise<void> {
  if (!chavePublicaPush()) return;
  const b = await banco(), l = (await comoRotina(b, (tx) => tx.query<Saida>("select * from app.rotina_avisos()"))).rows;
  for (let i = 0; i < l.length; i += 10) await Promise.all(l.slice(i, i + 10).map(async (a) => {
    const r = await enviar(a).catch(() => "falhou" as const);
    if (r === "morta") await comoRotina(b, (tx) => tx.query("select app.rotina_inscricao_morta($1)", [a.endereco]));
    if (r === "falhou") console.error("falha no aviso", new URL(a.endereco).hostname);
  }));
}
