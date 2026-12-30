import "server-only";
import { dataBR, dataISO, num } from "@/comum";
import type { Consultavel } from "@/db/conexao";
import { TIPO_CONDUTA, emBranco, linhas, type Prescricao, type TipoConduta } from "@/nucleo/conduta";
import { paraComprar } from "@/nucleo/coccao";
import { emBlocos, type Bloco, type Folha } from "@/nucleo/folha";
import { Conteudo, compras, totalDia, type Despensa } from "@/nucleo/plano";
import { despensaDe, ingredientesDe, refsDe } from "./comidas";

const DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
export const nomeDias = (d: number[]) => (d.length === 7 ? "Todos os dias" : [...d].sort().map((x) => DIAS[x]).join(", ").replace(/^./, (c) => c.toUpperCase()));
const peso = (g: number) => (g >= 1000 ? `${num(g / 1000, 1)} kg` : `${num(g, 0)} g`);
const quanto = (i: { medida: string; gramas: number }) => (i.medida.trim() ? `${i.medida.trim()} (${num(i.gramas, 0)} g)` : `${num(i.gramas, 0)} g`);

export async function montarPlano(tx: Consultavel, id: string): Promise<Folha> {
  const p = (await tx.query<{ nome: string; dias: number[]; conteudo: unknown; estado: string; com_ia: boolean; paciente: string; paciente_id: string; sem_peso: boolean | null }>("select l.nome, l.dias, l.conteudo, l.estado, l.com_ia, p.nome paciente, l.paciente_id, (select c.sem_peso from app.cuidado c where c.paciente_id = p.id) sem_peso from app.plano l join app.paciente p on p.id = l.paciente_id where l.id = $1", [id])).rows[0];
  if (!p) throw new Error("nao_encontrado");
  const c = Conteudo.parse(p.conteudo), d: Despensa = await despensaDe(tx, refsDe(c)), t = totalDia(c, d), pronto = p.estado === "aprovado" || p.estado === "liberado", b: Bloco[] = [...(pronto ? [] : [{ t: "nota", texto: "RASCUNHO. Este plano ainda não foi aprovado." } as Bloco]), { t: "nota", texto: nomeDias(p.dias) }];
  for (const r of c.refeicoes) {
    b.push({ t: "titulo", texto: [r.nome, r.hora].filter(Boolean).join(", ") });
    r.opcoes.forEach((o, i) => {
      if (r.opcoes.length > 1) b.push({ t: "sub", texto: o.nome || `Opção ${i + 1}` });
      if (o.itens.length) b.push({ t: "lista", itens: o.itens.map((x) => `${d[x.id]?.nome ?? "Alimento indisponível"}: ${quanto(x)}${x.subs.length ? `. Pode trocar por: ${x.subs.map((s) => `${d[s.id]?.nome ?? ""}, ${quanto(s)}`).join("; ")}` : ""}`) });
      if (o.texto.trim()) b.push(...emBlocos(o.texto));
      if (o.observacao.trim()) b.push({ t: "nota", texto: o.observacao });
      if (o.foto) b.push({ t: "foto", arquivo: o.foto });
    });
  }
  if (c.agua) b.push({ t: "titulo", texto: "Água" }, { t: "texto", texto: `${num(c.agua, 0)} ml por dia` });
  if (c.observacoes.trim()) b.push({ t: "titulo", texto: "Observações" }, ...emBlocos(c.observacoes));
  if (t.itens && !t.kcal.semDado && !p.sem_peso) b.push({ t: "nota", texto: `Total aproximado do dia: ${num(t.kcal.valor, 0)} kcal, ${num(t.ptn.valor, 0)} g de proteína, ${num(t.cho.valor, 0)} g de carboidrato e ${num(t.lip.valor, 0)} g de gordura.` });
  const condutas = (await tx.query<{ tipo: TipoConduta; titulo: string; conteudo: Prescricao }>("select tipo, titulo, conteudo from app.conduta where paciente_id = $1 and incluir and arquivado_em is null order by array_position(array['meta','suplemento','manipulado','fitoterapico','orientacao'], tipo), criado_em", [p.paciente_id])).rows;
  for (const x of condutas) if (!emBranco(x.tipo, x.titulo, x.conteudo)) b.push({ t: "titulo", texto: `${TIPO_CONDUTA[x.tipo]}: ${x.titulo}` }, ...(x.tipo === "orientacao" ? emBlocos(x.conteudo.texto) : [{ t: "lista", itens: linhas(x.tipo, x.conteudo) } as Bloco]));
  if ([...refsDe(c)].some((r) => d[r.id]?.fonte === "TACO")) b.push({ t: "nota", texto: "Composição dos alimentos: TACO, 4ª edição, NEPA/UNICAMP, 2011." });
  return { titulo: p.nome, paciente: p.paciente, data: dataBR(dataISO(new Date())), blocos: b, comIA: p.com_ia, assinar: pronto };
}
/** Compras de uma semana deste plano, guardadas junto com a entrega. */
export async function comprasDe(tx: Consultavel, c: Conteudo, dias: number) {
  const refs = refsDe(c), { receitas, base } = await ingredientesDe(tx, [...new Set(refs.filter((r) => r.tipo === "receita").map((r) => r.id))]);
  return compras([{ conteudo: c, dias }], { ...base, ...(await despensaDe(tx, refs)) }, receitas);
}
export async function montarCompras(tx: Consultavel, pacientes: string[]): Promise<{ folha: Folha; planos: number }> {
  const ps = (await tx.query<{ conteudo: unknown; dias: number[] }>("select conteudo, dias from app.plano where paciente_id = any($1::uuid[]) and estado = 'liberado' and arquivado_em is null", [pacientes])).rows.map((p) => ({ conteudo: Conteudo.parse(p.conteudo), dias: p.dias.length }));
  const refs = ps.flatMap((p) => refsDe(p.conteudo)), { receitas, base } = await ingredientesDe(tx, [...new Set(refs.filter((r) => r.tipo === "receita").map((r) => r.id))]);
  const d = { ...base, ...(await despensaDe(tx, refs)) };
  const nome = (await tx.query<{ n: string }>("select string_agg(nome, ', ' order by nome) n from app.paciente where id = any($1::uuid[])", [pacientes])).rows[0]?.n ?? null;
  return { planos: ps.length, folha: { titulo: "Lista de compras", paciente: nome, data: dataBR(dataISO(new Date())), blocos: [
    ...compras(ps, d, receitas).flatMap((g): Bloco[] => [{ t: "titulo", texto: g.grupo }, { t: "lista", itens: paraComprar(g.itens).map((i) => `${i.nome}: ${peso(i.cru)} por semana, ${peso((i.cru * 30) / 7)} por mês${i.pronto === null ? "" : ` (peso cru; pronto, ${peso(i.pronto)} por semana)`}`) }]),
    { t: "nota", texto: "Quantidades para comprar, pela primeira opção de cada refeição. O peso cru é estimado a partir do pronto pela tabela TACO e muda com o preparo. Alimento com casca ou osso pede um pouco mais." }] } };
}
