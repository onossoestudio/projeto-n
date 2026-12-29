import type { Pergunta, Respostas } from "./formulario";
const PONTOS = /\((\d+(?:[.,]\d+)?)\)\s*$/, numero = (t?: string) => (t ? Number(t.replace(",", ".")) : NaN);
/**
 * Pontos por opção escritos no próprio texto da opção: "Quase todos os dias (3)".
 * As faixas ficam em uma pergunta do tipo título: "Faixas: 0-4 leve; 5-9 moderado".
 */
export function resultadoDe(ps: Pergunta[], r: Respostas) {
  const comPontos = ps.filter((p) => p.tipo === "unica" && p.opcoes?.length && p.opcoes.every((o) => PONTOS.test(o)));
  if (!comPontos.length) return null;
  const pts = comPontos.map((p) => numero(PONTOS.exec(String(r[p.id] ?? ""))?.[1]));
  const pontos = pts.reduce((t, x) => t + (Number.isNaN(x) ? 0 : x), 0), completo = pts.every((x) => !Number.isNaN(x));
  const faixas = ps.find((p) => p.tipo === "titulo" && /^faixas:/i.test(p.texto))?.texto.replace(/^faixas:/i, "").split(";") ?? [];
  const faixa = completo ? faixas.map((f) => /^\s*(\d+(?:[.,]\d+)?)\s*-\s*(\d+(?:[.,]\d+)?)\s+(.+?)\s*$/.exec(f)).find((m) => m && pontos >= numero(m[1]) && pontos <= numero(m[2]))?.[3] : undefined;
  return { pontos, completo, faixa };
}
