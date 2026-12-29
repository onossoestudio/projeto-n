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
