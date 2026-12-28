import { z } from "zod";
const t = (n: number) => z.string().max(n).default("");
/** Uma forma só para suplemento, manipulado, fitoterápico, orientação e meta. Cada tipo usa os campos que precisa. */
export const Prescricao = z.object({
  texto: t(12000), via: t(60), forma: t(80), dose: t(200), horario: t(200), duracao: t(120), objetivo: t(400), marcas: t(300),
  componentes: z.array(z.object({ nome: z.string().max(160), quantidade: z.string().max(80) })).max(40).default([]),
  /** Fitoterápico */ nome_botanico: t(160), parte: t(80),
  /** Meta */ frequencia: t(120), prazo: t(20),
});
export type Prescricao = z.infer<typeof Prescricao>;
export const VAZIA: Prescricao = Prescricao.parse({});
export const TIPO_CONDUTA = { suplemento: "Suplemento", manipulado: "Manipulado", fitoterapico: "Fitoterápico", orientacao: "Orientação", meta: "Meta" } as const;
export type TipoConduta = keyof typeof TIPO_CONDUTA;
/** Recém-criada, só com o nome padrão e nada escrito: não pode chegar ao paciente. */
export const emBranco = (tipo: TipoConduta, titulo: string, p: Prescricao) => !linhas(tipo, p).length && ["", TIPO_CONDUTA[tipo].toLowerCase()].includes(titulo.trim().toLowerCase());
/** Uma marca só pede outra opção, quando houver. */
export const marcaUnica = (p: Prescricao) => p.marcas.trim() !== "" && p.marcas.split(/[,;\n]| ou /i).filter((m) => m.trim()).length === 1;
export function linhas(tipo: TipoConduta, p: Prescricao): string[] {
  const l: string[] = [], por = (r: string, v: string) => v.trim() && l.push(r ? `${r}: ${v.trim()}` : v.trim());
  if (tipo === "fitoterapico") { por("Nome botânico", p.nome_botanico); por("Parte usada", p.parte); }
  por("Forma", p.forma); por("Via", p.via);
  if (p.componentes.length) l.push(...p.componentes.filter((c) => c.nome.trim()).map((c) => `${c.nome}, ${c.quantidade}`));
  por("Dose", p.dose); por("Quando usar", p.horario); por("Por quanto tempo", p.duracao); por("Com que frequência", p.frequencia); por("Opções de marca", p.marcas); por("", p.texto);
  return l;
}
