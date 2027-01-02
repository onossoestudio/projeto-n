import type { Bloco } from "./folha";
import { chaveExplicacao, opcoesDe, pedeExplicacao, vazia, type Pergunta, type Respostas } from "./formulario";

export const CATEGORIA = { refeicao: "Refeição", exercicio: "Exercício", outro: "Outro" } as const;
export type Categoria = keyof typeof CATEGORIA;
export const REACAO = { gostei: "Gostei", forca: "Continue assim", atencao: "Vamos conversar" } as const;
export type Reacao = keyof typeof REACAO;
export const FREQUENCIA = { uma: "Uma vez", diaria: "Todo dia", dias: "Dias da semana", semanal: "Toda semana", quinzenal: "A cada 2 semanas", tres_semanas: "A cada 3 semanas", quatro_semanas: "A cada 4 semanas", mensal: "Todo mês", datas: "Datas escolhidas" } as const;
export type Frequencia = keyof typeof FREQUENCIA;
/** Tipos de aviso que a pessoa pode desligar. Água e refeição começam desligados. */
export const AVISOS = { plano: "Plano atualizado", material: "Materiais e documentos", avaliacao: "Avaliações liberadas", interacao: "Respostas no diário e mensagens", consulta: "Consultas", monitoramento: "Perguntas para responder", refeicao: "Hora das refeições do plano", agua: "Hora de beber água" } as const;
export type TipoAviso = keyof typeof AVISOS;
export const avisoLigado = (a: Record<string, unknown>, t: TipoAviso) => (typeof a[t] === "boolean" ? (a[t] as boolean) : t !== "agua" && t !== "refeicao");

export type Refeicao = { nome: string; hora: string | null; blocos: Bloco[] };
/** Separa a folha entregue em refeições e no resto (água, observações, orientações). As primeiras `n` seções são refeições. */
export function partesDoPlano(blocos: Bloco[], n: number, calorias: boolean): { antes: Bloco[]; refeicoes: Refeicao[]; resto: Refeicao[] } {
  const antes: Bloco[] = [], partes: Refeicao[] = [];
  for (const b of blocos) {
    if (b.t === "nota" && !calorias && /^Total aproximado do dia/.test(b.texto)) continue;
    if (b.t === "titulo") { const h = /^(.*), ([0-2]\d:[0-5]\d)$/.exec(b.texto); partes.push({ nome: h ? h[1]! : b.texto, hora: h ? h[2]! : null, blocos: [] }); }
    else (partes.at(-1)?.blocos ?? antes).push(b);
  }
  return { antes, refeicoes: partes.slice(0, n), resto: partes.slice(n) };
}
/** A próxima refeição com hora marcada, com meia hora de tolerância para quem está comendo agora. */
export function proxima(rs: Refeicao[], agora: string): Refeicao | null {
  const min = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3)), t = min(agora) - 30;
  return rs.filter((r) => r.hora && min(r.hora) >= t).sort((a, b) => min(a.hora!) - min(b.hora!))[0] ?? null;
}
/** Em cada dia vale o plano entregue por último entre os que cobrem aquele dia. A lista vem da mais nova para a mais antiga. */
export const planoDoDia = <T extends { dias: number[] | null }>(l: T[], dia: number) => l.find((p) => p.dias?.includes(dia)) ?? null;
export const vigentes = <T extends { dias: number[] | null }>(l: T[]) => [...new Set([0, 1, 2, 3, 4, 5, 6].map((d) => planoDoDia(l, d)).filter((p): p is T => !!p))];

/** Só aceita resposta que combina com a pergunta enviada. Devolve o que ficou, ou a primeira obrigatória em branco. */
export function conferirRespostas(ps: Pergunta[], r: Respostas): { respostas: Respostas } | { falta: string } {
  const s: Respostas = {};
  for (const p of ps) {
    if (p.tipo === "titulo") continue;
    const v = r[p.id], opcoes = opcoesDe(p);
    const ok = vazia(v) ? null : p.tipo === "longo" ? String(v).slice(0, 4000) : p.tipo === "texto" ? String(v).slice(0, 400)
      : p.tipo === "numero" ? (typeof v === "number" && Number.isFinite(v) ? v : null)
      : p.tipo === "multipla" ? (Array.isArray(v) ? v.filter((x) => opcoes.includes(x)) : null) : opcoes.includes(String(v)) ? String(v) : null;
    if (vazia(ok ?? undefined)) { if (p.obrigatoria) return { falta: p.texto }; } else s[p.id] = ok;
    if (pedeExplicacao(p, s[p.id])) { const x = String(r[chaveExplicacao(p.id)] ?? "").trim().slice(0, 1000); if (!x) return { falta: `${p.texto} (explique a resposta)` }; s[chaveExplicacao(p.id)] = x; }
  }
  return Object.keys(s).length ? { respostas: s } : { falta: "" };
}
