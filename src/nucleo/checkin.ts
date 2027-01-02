import { HUMORES, vazia, type Pergunta, type Respostas } from "./formulario";

/** Leitura das respostas entre as consultas. A nota só resume o que a nutricionista marcou como contável. Não é diagnóstico. */
export const CLASSES = ["Muito ruim", "Ruim", "Neutro", "Bom", "Muito bom"] as const;
const invertida = (p: Pergunta, v: number) => (p.melhor === "baixo" ? 100 - v : v);
/** De 0 a 100, ou nulo quando a pergunta não conta ou ficou sem resposta. */
export function notaDe(p: Pergunta, r: Respostas[string] | undefined): number | null {
  if (vazia(r)) return null;
  if (p.tipo === "unica") { const n = p.notas?.[p.opcoes?.indexOf(String(r)) ?? -1]; return typeof n === "number" ? n * 25 : null; }
  if (!p.melhor) return null;
  if (p.tipo === "escala") return invertida(p, Number(r) * 10);
  if (p.tipo === "humor") { const i = HUMORES.indexOf(String(r) as (typeof HUMORES)[number]); return i < 0 ? null : invertida(p, i * 25); }
  if (p.tipo === "sim_nao") return invertida(p, r === "Sim" ? 100 : 0);
  return null;
}
/** Média ponderada pelo peso de cada pergunta. Pergunta em branco não puxa a nota para baixo. */
export function notaGeral(ps: Pergunta[], r: Respostas): number | null {
  let soma = 0, pesos = 0;
  for (const p of ps) { const n = notaDe(p, r[p.id]); if (n !== null) { const peso = p.peso ?? 1; soma += n * peso; pesos += peso; } }
  return pesos ? Math.round(soma / pesos) : null;
}
export const faixaDaNota = (n: number) => (n >= 70 ? "Bom" : n >= 40 ? "Médio" : "Atenção");
/** Valor para o gráfico, na escala em que a pessoa respondeu. */
const valorDe = (p: Pergunta, r: Respostas[string] | undefined) => {
  if (vazia(r)) return null;
  if (p.tipo === "numero") return typeof r === "number" ? r : null;
  if (p.tipo === "escala") return Number(r);
  if (p.tipo === "humor") { const i = HUMORES.indexOf(String(r) as (typeof HUMORES)[number]); return i < 0 ? null : i + 1; }
  return null;
};
type Feito = { monitoramento_id?: string; perguntas: Pergunta[]; respostas: Respostas | null; respondido_em: Date | null };
export type Linha = { id: string; titulo: string; unidade: string; marcas?: number[]; pontos: { x: number; y: number }[] };
/** Uma linha por pergunta que vira número. Trocou o tipo ou a unidade, começa outra linha: as medidas não se misturam. */
export function linhasDe(es: Feito[], semPeso = false): Linha[] {
  const l = new Map<string, Linha>();
  for (const e of [...es].filter((x) => x.respondido_em && x.respostas).sort((a, b) => a.respondido_em!.getTime() - b.respondido_em!.getTime())) for (const p of e.perguntas) {
    const y = valorDe(p, e.respostas![p.id]); if (y === null || !Number.isFinite(y)) continue;
    if (semPeso && p.tipo === "numero" && (/^(kg|quilos?)$/i.test(p.unidade ?? "") || /\b(peso|pesou|pesando|quilos?|kg)\b/i.test(p.texto))) continue;
    const unidade = p.tipo === "escala" ? "0 a 10" : p.tipo === "humor" ? "1 a 5" : p.unidade ?? "", id = `${e.monitoramento_id ?? ""}|${p.id}|${p.tipo}|${unidade}`;
    const linha = l.get(id) ?? { id, titulo: p.texto, unidade, pontos: [], ...(p.tipo === "escala" ? { marcas: [0, 5, 10] } : p.tipo === "humor" && { marcas: [1, 2, 3, 4, 5] }) };
    linha.titulo = p.texto; linha.pontos.push({ x: e.respondido_em!.getTime(), y }); l.set(id, linha);
  }
  return [...l.values()].filter((x) => x.pontos.length > 1);
}
type Passado = Feito & { monitoramento_id: string; titulo: string; vence_em: Date };
/** Motivos para procurar a pessoa antes da consulta: dois prazos seguidos sem resposta, ou nota que caiu e ficou baixa por duas vezes. */
export function sinaisDe(es: Passado[], agora = Date.now()): string[] {
  const por = new Map<string, Passado[]>(), sinais = new Set<string>();
  for (const e of es) if (e.respondido_em || e.vence_em.getTime() < agora) por.set(e.monitoramento_id, [...(por.get(e.monitoramento_id) ?? []), e]);
  for (const l of por.values()) {
    l.sort((a, b) => b.vence_em.getTime() - a.vence_em.getTime());
    let mudos = 0; while (mudos < l.length && !l[mudos]!.respondido_em) mudos++;
    if (mudos >= 2) sinais.add(`Não respondeu às últimas ${mudos} vezes: ${l[0]!.titulo}.`);
    const ns = l.filter((e) => e.respostas).map((e) => notaGeral(e.perguntas, e.respostas!)).filter((n): n is number => n !== null), antes = ns.slice(2, 6);
    if (!mudos && antes.length) { const media = antes.reduce((a, b) => a + b, 0) / antes.length; if (ns[0]! <= media - 25 && ns[1]! <= media - 25) sinais.add(`A nota caiu de ${Math.round(media)} para ${ns[0]} e ficou baixa por duas vezes: ${l[0]!.titulo}.`); }
  }
  return [...sinais];
}
/** Mudou a lista de opções: cada nota segue a sua opção. Só trocou o texto de uma linha: a nota daquela linha fica. */
export function notasAoMudar(antes: string[], notas: (number | null)[] | undefined, depois: string[]) {
  if (!notas) return undefined;
  const limpo = (o: string) => o.trim();
  return depois.map((o, i) => { const j = antes.findIndex((x) => limpo(x) !== "" && limpo(x) === limpo(o)); return (j >= 0 ? notas[j] : antes.length === depois.length ? notas[i] : null) ?? null; });
}
/** Tira linha vazia e repetida sem soltar a nota da opção certa. */
export function opcoesComNotas(opcoes: string[], notas: (number | null)[] | undefined) {
  const m = new Map<string, number | null>();
  opcoes.forEach((o, i) => { const k = o.trim(); if (k && !m.has(k)) m.set(k, notas?.[i] ?? null); });
  return { opcoes: [...m.keys()], notas: [...m.values()] };
}
/** O paciente recebe a pergunta, nunca o peso nem a classificação que a nutricionista deu às respostas. */
export const semNotas = (ps: Pergunta[]): Pergunta[] => ps.map(({ notas: _n, peso: _p, melhor: _m, ...p }) => p);
