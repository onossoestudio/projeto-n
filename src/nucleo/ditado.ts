import type { Comida } from "./plano";

export const semAcento = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const MUDAS = new Set(["de", "da", "do", "das", "dos", "com", "sem", "em", "ao", "a", "o", "e", "tipo", "um", "uma"]);
const singular = (p: string) => (/(oes|aes)$/.test(p) ? p.slice(0, -3) + "ao" : /ais$/.test(p) && p.length > 4 ? p.slice(0, -2) + "l" : /[aeiou][rz]es$/.test(p) ? p.slice(0, -2) : /[aeiou]s$/.test(p) && p.length > 3 ? p.slice(0, -1) : p);
/** Palavras que servem para procurar o alimento na tabela, na ordem em que foram ditas. */
export const palavras = (nome: string) => [...new Set(semAcento(nome).split(/[^a-z0-9]+/).filter((p) => p.length > 1 && !MUDAS.has(p)).map(singular))].slice(0, 6);
/** Tentativas de busca, da mais exata à mais aberta. A última fica só com o alimento principal. */
export function buscas(nome: string): string[] {
  const p = palavras(nome);
  return p.map((_, i) => p.slice(0, p.length - i).join(" "));
}
/** Peso da medida dita, quando a tabela conhece a medida. Sem isso, fica zero e a tela pede o peso: nada é inventado. */
export function pesoDaMedida(c: Comida, quantidade: number, medida: string): number {
  const alvo = palavras(medida).join(" ");
  if (!alvo || !(quantidade > 0)) return 0;
  const m = c.medidas.find((x) => palavras(x.nome).join(" ") === alvo) ?? c.medidas.find((x) => palavras(x.nome).join(" ").startsWith(alvo));
  return m ? Math.min(5000, Math.round(m.gramas * quantidade * 10) / 10) : 0;
}
const CRU = /,\s*cru[as]?\b/i;
/** Plano fala de comida pronta: se existe a versão cozida do mesmo alimento, ela vem antes da crua. Quem disse "cru" recebe o cru. */
export function preferirPronto<T extends { nome: string }>(dito: string, l: T[]): T[] {
  const um = l[0];
  if (!um || !CRU.test(um.nome) || /\bcru[as]?\b/.test(semAcento(dito))) return l;
  const base = um.nome.split(CRU)[0]!, i = l.findIndex((x) => x.nome.startsWith(`${base}, cozid`));
  return i > 0 ? [l[i]!, ...l.filter((_, j) => j !== i)] : l;
}
/** O tipo mais comum no prato, para quem disse só o nome: "frango" não pode virar coração de frango. */
const COMUM: Record<string, string> = { feijao: "carioca", frango: "peito", banana: "prata", arroz: "tipo 1" };
const MIUDOS = /\b(coracao|figado|moela|miudos)\b/;
export function preferirComum<T extends { nome: string }>(dito: string, l: T[]): T[] {
  const d = semAcento(dito), tipo = COMUM[palavras(dito)[0] ?? ""];
  const nota = (x: T) => { const n = semAcento(x.nome); return MIUDOS.test(n) && !MIUDOS.test(d) ? 2 : tipo && n.includes(tipo) ? 0 : 1; };
  return l.map((x, i) => ({ x, i, n: nota(x) })).sort((a, b) => a.n - b.n || a.i - b.i).map((o) => o.x);
}
