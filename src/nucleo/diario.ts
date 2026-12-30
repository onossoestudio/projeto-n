import type { Refeicao } from "./paciente";
/** O que a pessoa comeu em um registro. `plano` guarda o que estava previsto quando ela trocou, mudou a quantidade ou não comeu. */
export type Porcao = { nome: string; quanto: string; plano: string | null; nao: boolean };
export type Alimento = { nome: string; quanto: string };
export type ItemDoPlano = Alimento & { trocas: Alimento[] };
export type OpcaoDoPlano = { nome: string; itens: ItemDoPlano[]; notas: string[] };
export type RefeicaoDoPlano = { nome: string; hora: string | null; opcoes: OpcaoDoPlano[] };
export type PlanoDoDiario = { id: string; dias: number[] | null; refeicoes: RefeicaoDoPlano[] };

/** Uma linha do plano entregue: "Arroz: 3 colheres (75 g). Pode trocar por: Batata, 1 unidade (140 g); Mandioca, 90 g". */
export function lerItem(texto: string): ItemDoPlano | null {
  const m = /^([^:]{2,240}): (.*?)(?:\. Pode trocar por: (.*))?$/s.exec(texto);
  if (!m) return null;
  return { nome: m[1]!, quanto: m[2]!, trocas: (m[3] ?? "").split("; ").flatMap((t) => { const s = /^(.+), (.+)$/s.exec(t); return s ? [{ nome: s[1]!, quanto: s[2]! }] : t.trim() ? [{ nome: t, quanto: "" }] : []; }) };
}
export function lerRefeicao(r: Refeicao): RefeicaoDoPlano {
  const opcoes: OpcaoDoPlano[] = [], atual = () => { if (!opcoes.length) opcoes.push({ nome: "", itens: [], notas: [] }); return opcoes.at(-1)!; };
  for (const b of r.blocos) {
    // Subtítulo depois de comida é opção nova. Sem nada antes, é a primeira.
    if (b.t === "sub") opcoes.push({ nome: b.texto, itens: [], notas: [] });
    else if (b.t === "lista") for (const x of b.itens) { const i = lerItem(x); if (i) atual().itens.push(i); else atual().notas.push(x); }
    else if (b.t === "texto" || b.t === "nota") atual().notas.push(b.texto);
  }
  return { nome: r.nome, hora: r.hora, opcoes: opcoes.filter((o) => o.itens.length || o.notas.length) };
}
/** Dois lanches com o mesmo nome no plano: a hora entra no nome, e o registro sabe de qual se trata. */
export const semRepetir = <T extends { nome: string; hora: string | null }>(rs: T[]): T[] => rs.map((r, n) => (rs.some((x, k) => k !== n && x.nome === r.nome) ? { ...r, nome: `${r.nome}, ${r.hora ?? n + 1}` } : r));
/** O que a pessoa marcou em cada alimento do plano: o número da opção, outra coisa ou não comi. */
export const OUTRA = -1, NAO = -2;
export type Escolha = { qual: number; nome: string; quanto: string };
export const escolhasDe = (o?: OpcaoDoPlano): Escolha[] => (o?.itens ?? []).map((i) => ({ qual: 0, nome: "", quanto: i.quanto }));
const previsto = (i: Alimento) => (i.quanto ? `${i.nome}: ${i.quanto}` : i.nome).slice(0, 400);
/** Devolve o que guardar, ou o nome do alimento que ficou sem resposta. */
export function porcoesDe(o: OpcaoDoPlano | undefined, es: Escolha[], extras: Porcao[]): { porcoes: Porcao[] } | { falta: string } {
  const l: Porcao[] = [];
  for (const [n, i] of (o?.itens ?? []).entries()) {
    const e = es[n]; if (!e) continue;
    const quanto = e.quanto.trim();
    if (e.qual === NAO) { l.push({ nome: i.nome, quanto: "", plano: previsto(i), nao: true }); continue; }
    if (e.qual === OUTRA) { if (!e.nome.trim()) return { falta: i.nome }; l.push({ nome: e.nome.trim(), quanto, plano: previsto(i), nao: false }); continue; }
    const x = [i, ...i.trocas][e.qual] ?? i;
    l.push({ nome: x.nome, quanto, plano: x === i && quanto === i.quanto.trim() ? null : previsto(i), nao: false });
  }
  for (const x of extras) if (x.nome.trim()) l.push({ ...x, nome: x.nome.trim(), quanto: x.quanto.trim() });
  return { porcoes: l.slice(0, 40) };
}
/** Uma linha curta para listas: só o que foi comido. */
export const resumoDasPorcoes = (ps: Porcao[]) => ps.filter((p) => !p.nao).map((p) => (p.quanto ? `${p.nome}, ${p.quanto}` : p.nome)).join("; ");
/** Junta por dia, do jeito que veio: do mais novo para o mais antigo. */
export function porDia<T extends { quando: Date }>(l: T[], dia: (d: Date) => string): [string, T[]][] {
  const m = new Map<string, T[]>();
  for (const x of l) { const k = dia(x.quando); m.set(k, [...(m.get(k) ?? []), x]); }
  return [...m];
}
