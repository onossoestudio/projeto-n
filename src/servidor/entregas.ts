import "server-only";
import { dataBR, dataISO, num } from "@/comum";
import type { Consultavel } from "@/db/conexao";
import { conflitosDaComida, trava } from "@/nucleo/alergia";
import { posicao, type Resultado } from "@/nucleo/exames";
import type { Bloco } from "@/nucleo/folha";
import { FONTE_GRUPOS } from "@/nucleo/prontos";
import { despensaDe } from "./comidas";
import { cuidadoDe } from "./cuidados";
/** Lista de substituição, por grupo: o que muda é o alimento, a energia da porção fica parecida. */
export type Trocas = { nome: string; kcal: number | null; itens: { nome: string; medida: string; gramas: number }[] }[];
export async function montarTrocas(tx: Consultavel, paciente: string, grupos: string[]) {
  const gs = (await tx.query<{ nome: string; itens: { id: string; tipo: string; gramas: number; medida: string }[] }>("select nome, itens from app.grupo_equivalente where id = any($1::uuid[]) and arquivado_em is null order by nome", [grupos])).rows;
  const d = await despensaDe(tx, gs.flatMap((g) => g.itens)), alergias = (await cuidadoDe(tx, paciente))?.alergias ?? [], fora = new Set<string>(), conferir = new Set<string>(), trocas: Trocas = [];
  for (const g of gs) {
    const itens = g.itens.flatMap((i) => {
      const c = d[i.id]; if (!c || !i.gramas) return [];
      const xs = conflitosDaComida(alergias, c);
      // O que a ficha diz que faz mal não entra na lista de ninguém.
      if (xs.some(trava)) { fora.add(c.nome); return []; }
      for (const x of xs) conferir.add(x.alergia);
      return [{ nome: c.nome, medida: i.medida, gramas: i.gramas, kcal: c.n.kcal ? (c.n.kcal * i.gramas) / 100 : null }];
    });
    const k = itens.flatMap((i) => i.kcal ?? []);
    if (itens.length > 1) trocas.push({ nome: g.nome, kcal: k.length ? Math.round(k.reduce((a, b) => a + b, 0) / k.length / 5) * 5 : null, itens: itens.map(({ nome, medida, gramas }) => ({ nome, medida, gramas })) });
  }
  const blocos: Bloco[] = [{ t: "nota", texto: "Troque um alimento por outro do mesmo grupo, na quantidade indicada." }, ...trocas.flatMap((g): Bloco[] => [{ t: "titulo", texto: g.nome }, { t: "lista", itens: g.itens.map((i) => `${i.nome}: ${i.medida ? `${i.medida} (${num(i.gramas, 0)} g)` : `${num(i.gramas, 0)} g`}`) }]), { t: "nota", texto: FONTE_GRUPOS }];
  return { conteudo: { trocas, folha: { titulo: "Lista de substituição", data: dataBR(dataISO(new Date())), assinar: true, blocos } }, fora: [...fora], conferir: [...conferir] };
}
/** Resultado de exame revisado, com a faixa que veio no laudo. A leitura do que isso significa é da nutricionista. */
export async function montarExame(tx: Consultavel, id: string) {
  const c = (await tx.query<{ data: string; laboratorio: string | null; resultados: Resultado[]; estado: string }>("select data::text, laboratorio, resultados, estado from app.coleta where id = $1 and arquivado_em is null", [id])).rows[0];
  if (!c || c.estado !== "revisado") throw new Error("nao_encontrado");
  const l = c.resultados.filter((r) => r.nome && (r.valor !== null || r.texto)), n = (v: number | null) => (v === null ? null : num(v, 3));
  const faixa = (r: Resultado) => (r.minimo !== null && r.maximo !== null ? `${n(r.minimo)} a ${n(r.maximo)}` : r.minimo !== null ? `a partir de ${n(r.minimo)}` : r.maximo !== null ? `até ${n(r.maximo)}` : "Sem faixa");
  const blocos: Bloco[] = [...(c.laboratorio ? [{ t: "nota", texto: c.laboratorio } as Bloco] : []), { t: "tabela", cab: ["Exame", "Resultado", "Faixa do laudo", "Posição"], linhas: l.map((r) => [r.nome, r.valor !== null ? `${n(r.valor)} ${r.unidade}`.trim() : r.texto, faixa(r), posicao(r) ?? "Sem faixa"]) },
    { t: "nota", texto: "A posição só compara o número com a faixa do próprio laudo. Não é diagnóstico: converse sobre o resultado na consulta." }];
  return { titulo: `Exames de ${dataBR(c.data)}`, vazio: !l.length, conteudo: { data: c.data, resultados: l.map(({ nome, valor, unidade }) => ({ nome, valor, unidade })), folha: { titulo: `Exames de ${dataBR(c.data)}`, data: dataBR(c.data), blocos } } };
}
