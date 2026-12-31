/** O número do sino conta só o que chegou depois do último clique nele. */
export type NoSino = { href: string; texto: string };
const quantos = (p: NoSino) => Number.parseInt(p.texto) || 1;
const curto = (t: string) => { let h = 5381; for (let i = 0; i < t.length; i++) h = (Math.imul(h, 33) ^ t.charCodeAt(i)) >>> 0; return h.toString(36); };
/** O que fica no navegador: endereço resumido e quantidade. Nada que diga quem é o paciente. */
export const marcarVistos = (quem: string, l: NoSino[]) => [curto(quem), ...l.map((p) => `${curto(p.href + p.texto.replace(/^\d+/, "").slice(0, 6))}-${quantos(p)}`)].join(".");
export function naoVistos(quem: string, l: NoSino[], vistos: string | undefined) {
  const [dono, ...resto] = (vistos ?? "").split("."), m = new Map(dono === curto(quem) ? resto.map((x) => x.split("-") as [string, string]) : []);
  return l.filter((p) => { const [, chave] = marcarVistos("", [p]).split("."); const [k, n] = chave!.split("-"); return Number(n) > Number(m.get(k!) ?? 0); }).length;
}
