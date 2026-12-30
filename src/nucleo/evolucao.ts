/** Comparação de duas avaliações, para o espaço do paciente. Só entra o que a nutricionista liberou. */
export type Avaliada = { id: string; data: string; medidas?: Record<string, number>; gordura?: number | null; metodo?: string; protocolo?: string | null };
export type Quadro = { datas: string[]; gordura: (number | null)[]; jeitos: (string | null)[]; medidas: { nome: string; valores: (number | null)[]; direta: string | null }[] };
/** Gordura lida direto de um aparelho já aparece como gordura corporal quando ele é o método das duas. */
const DIRETAS: Record<string, string> = { bio_gordura: "bioimpedancia", us_gordura: "ultrassom", dxa_gordura: "densitometria" };
/** Como a gordura foi medida. Dobras sem a fórmula registrada não se comparam com nada. */
export const jeito = (a: Avaliada) => (!a.metodo || a.metodo === "nenhum" ? null : a.metodo !== "dobras" ? a.metodo : a.protocolo ? `dobras ${a.protocolo}` : null);
/** Recebe da mais antiga para a mais nova. "esconder" tira os campos de peso antes de a tela receber os números. */
export function montarQuadro(l: Avaliada[], campos: Record<string, readonly [string, string, ...unknown[]]>, esconder: string[]): Quadro {
  return {
    datas: l.map((a) => a.data), gordura: l.map((a) => a.gordura ?? null), jeitos: l.map(jeito),
    medidas: Object.entries(campos).filter(([k]) => !esconder.includes(k) && l.filter((a) => a.medidas?.[k] !== undefined).length > 1)
      .map(([k, [nome, unidade]]) => ({ nome: unidade ? `${nome} (${unidade})` : nome, valores: l.map((a) => a.medidas?.[k] ?? null), direta: DIRETAS[k] ?? null })),
  };
}
export type LinhaPar = { nome: string; antes: number; depois: number; diferenca: number };
/** A ordem é sempre a do tempo, seja qual for a ordem da escolha. */
export function parear(q: Quadro, x: number, y: number): { linhas: LinhaPar[]; metodosDiferentes: boolean } {
  const a = Math.min(x, y), b = Math.max(x, y), linhas: LinhaPar[] = [];
  const por = (nome: string, v: (number | null)[]) => { const antes = v[a], depois = v[b]; if (a !== b && antes != null && depois != null) linhas.push({ nome, antes, depois, diferenca: Math.round((depois - antes) * 10) / 10 || 0 }); };
  const mesmo = q.jeitos[a] !== null && q.jeitos[a] === q.jeitos[b];
  if (mesmo) por("Gordura corporal (%)", q.gordura);
  for (const m of q.medidas) if (!(mesmo && m.direta && m.direta === q.jeitos[a])) por(m.nome, m.valores);
  return { linhas, metodosDiferentes: a !== b && !mesmo && q.gordura[a] != null && q.gordura[b] != null };
}
export type MesDoDiario = { mes: string; registros: number; dias: number; agua: number | null };
/** `numero` conta a partir do primeiro mês com dado, seguido, mesmo que um mês no meio esteja vazio. `avaliacao` é a última do mês. */
export type Mes = MesDoDiario & { numero: number; avaliacao: number | null };
const cardinal = (m: string) => Number(m.slice(0, 4)) * 12 + Number(m.slice(5, 7));
export function montarMeses(datas: string[], diario: MesDoDiario[]): Mes[] {
  const m = new Map<string, Omit<Mes, "numero">>(diario.map((d) => [d.mes, { ...d, avaliacao: null }]));
  datas.forEach((d, i) => { const k = d.slice(0, 7); m.set(k, { ...(m.get(k) ?? { mes: k, registros: 0, dias: 0, agua: null }), avaliacao: i }); });
  const l = [...m.values()].sort((a, b) => a.mes.localeCompare(b.mes));
  return l.map((x) => ({ ...x, numero: cardinal(x.mes) - cardinal(l[0]!.mes) + 1 }));
}
export type LinhaMes = { nome: string; antes: number | null; depois: number | null };
/** O que a pessoa fez em cada mês, para ler junto das medidas. */
export const linhasDoDiario = (a: Mes, b: Mes): LinhaMes[] => ([["Dias com registro", "dias"], ["Registros no diário", "registros"], ["Água por dia (ml)", "agua"]] as const).map(([nome, k]) => ({ nome, antes: a[k], depois: b[k] })).filter((l) => l.antes || l.depois);
