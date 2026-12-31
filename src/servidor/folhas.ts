import { escolhas, type Autorizacao } from "@/nucleo/termos";
import "server-only";
import { dataBR, dataISO, diaCurto, num } from "@/comum";
import type { Consultavel } from "@/db/conexao";
import { TIPO_CONDUTA, emBranco, linhas, type Prescricao, type TipoConduta } from "@/nucleo/conduta";
import { citaPeso } from "@/nucleo/alergia";
import { FONTE_OMS, INDICES, avaliar, diasDeVida } from "@/nucleo/crescimento";
import { emBlocos, type Bloco, type Folha } from "@/nucleo/folha";
import { CAMPOS, METODOS, PROTOCOLOS, resumo, type Medidas, type Metodo } from "@/nucleo/medidas";
import { ingredientesDe } from "./comidas";

const hoje = () => dataBR(dataISO(new Date()));
const um = async <T extends Record<string, unknown>>(tx: Consultavel, sql: string, id: string) => { const l = (await tx.query<T>(sql, [id])).rows[0]; if (!l) throw new Error("nao_encontrado"); return l; };

export async function montarDocumento(tx: Consultavel, id: string): Promise<Folha> {
  const d = await um<{ titulo: string; texto: string; com_ia: boolean; codigo: string | null; emitido_em: Date | null; estado: string; nome: string; aceito_em: Date | null; aceito_nome: string | null; aceito_autorizacoes: Autorizacao[] | null; autorizacoes: Autorizacao[] | null }>(tx, "select d.autorizacoes, d.aceito_autorizacoes, d.titulo, d.texto, d.com_ia, d.codigo, d.emitido_em, d.estado, d.aceito_em, d.aceito_nome, p.nome from app.documento d join app.paciente p on p.id = d.paciente_id where d.id = $1", id);
  const b = emBlocos(d.texto);
  if (d.estado !== "emitido") b.unshift({ t: "nota", texto: d.estado === "anulado" ? "DOCUMENTO ANULADO. Não tem validade." : "RASCUNHO. Este documento ainda não foi emitido." });
  if (d.aceito_em) b.push({ t: "nota", texto: `Aceito por ${d.aceito_nome} em ${diaCurto(d.aceito_em)}, pelo link enviado.${escolhas(d.autorizacoes, d.aceito_autorizacoes)}` });
  return { titulo: d.titulo, paciente: d.nome, data: d.emitido_em ? diaCurto(d.emitido_em) : hoje(), blocos: b, comIA: d.com_ia, codigo: d.codigo, endereco: `${process.env.APP_URL}/verificar`, assinar: d.estado === "emitido" };
}
/** Tudo o que está marcado para sair na conduta do paciente. */
export async function montarConduta(tx: Consultavel, id: string): Promise<Folha> {
  const p = await um<{ nome: string }>(tx, "select nome from app.paciente where id = $1", id);
  const cs = (await tx.query<{ tipo: TipoConduta; titulo: string; conteudo: Prescricao }>("select tipo, titulo, conteudo from app.conduta where paciente_id = $1 and incluir and arquivado_em is null order by tipo, criado_em", [id])).rows.filter((c) => !emBranco(c.tipo, c.titulo, c.conteudo));
  if (!cs.length) throw new Error("nao_encontrado");
  return { titulo: "Prescrição e orientações", paciente: p.nome, data: hoje(), assinar: true, blocos: cs.flatMap((c): Bloco[] => [{ t: "titulo", texto: `${TIPO_CONDUTA[c.tipo]}: ${c.titulo}` }, ...(c.tipo === "orientacao" ? emBlocos(c.conteudo.texto) : [{ t: "lista", itens: linhas(c.tipo, c.conteudo) } as Bloco])]) };
}
/** Campos que revelam o peso: não saem para quem combinou não falar dele. */
export const CAMPOS_DE_PESO = ["peso", "peso_usual", "bio_massa_magra", "bio_muscular", "dxa_massa_magra"];
export async function montarAvaliacao(tx: Consultavel, id: string): Promise<Folha> {
  const a = await um<{ data: string; medidas: Medidas; metodo: Metodo; protocolo: string | null; gordura: string | null; nome: string; sexo: "feminino" | "masculino" | null; idade: number | null; observacao: string | null; sem_peso: boolean | null; nascimento: string | null }>(tx,
    "select a.data::text, (select c.sem_peso from app.cuidado c where c.paciente_id = p.id) sem_peso, a.medidas, a.metodo, a.protocolo, a.gordura, a.observacao, p.nome, p.sexo, p.nascimento::text, extract(year from age(a.data, p.nascimento))::int idade from app.avaliacao a join app.paciente p on p.id = a.paciente_id where a.id = $1", id);
  const g = a.gordura === null ? null : Number(a.gordura), r = resumo(a.medidas, g, a), l: string[][] = [];
  // Sem falar de peso: saem também as massas, porque a soma delas é o peso.
  const semPeso = !!a.sem_peso, some = CAMPOS_DE_PESO;
  const jovem = a.sexo && a.nascimento && a.idade !== null && a.idade < 20 ? avaliar(a.sexo, diasDeVida(a.nascimento, a.data), a.medidas) : [];
  if (r.imc && !semPeso && !jovem.length) l.push(["IMC", `${num(r.imc)} kg/m²${r.classe ? `, ${r.classe.nome.toLowerCase()} (${r.classe.referencia})` : ""}`]);
  for (const x of jovem) if (!semPeso || x.ind === "estatura") l.push([INDICES[x.ind].nome, `${num(x.valor, 1)} ${INDICES[x.ind].unidade}. ${x.classe}, escore z ${num(x.z, 2)}`]);
  if (g !== null) l.push(["Gordura corporal", `${num(g)}%, por ${METODOS[a.metodo].toLowerCase()}${a.protocolo ? ` (${PROTOCOLOS[a.protocolo]?.referencia})` : ""}${a.metodo === "foto" ? ". Estimativa, não é medida" : ""}`]);
  if (r.massaMagra !== null && !semPeso) l.push(["Massa magra", `${num(r.massaMagra)} kg`], ["Massa gorda", `${num(r.massaGorda!)} kg`]);
  if (r.rcq !== null) l.push(["Relação cintura e quadril", num(r.rcq, 2)]);
  return { titulo: "Avaliação física", paciente: a.nome, data: dataBR(a.data), assinar: true, blocos: [
    ...(l.length ? [{ t: "titulo", texto: "Resultados" } as Bloco, { t: "tabela", cab: ["Medida", "Resultado"], linhas: l } as Bloco] : []),
    { t: "titulo", texto: "Medidas" }, { t: "tabela", cab: ["Medida", "Valor"], linhas: Object.entries(a.medidas).filter(([k]) => !semPeso || !some.includes(k)).map(([k, v]) => [CAMPOS[k]?.[0] ?? k, `${num(v)} ${CAMPOS[k]?.[1] ?? ""}`]) },
    ...(jovem.length ? [{ t: "nota", texto: `Referência: ${FONTE_OMS}.` } as Bloco] : []),
    ...(a.observacao && !(semPeso && citaPeso(a.observacao)) ? emBlocos(a.observacao) : [])] };
}
/** Uma orientação ou prescrição sozinha, para o espaço do paciente. */
export async function montarUmaConduta(tx: Consultavel, id: string): Promise<Folha> {
  const c = await um<{ tipo: TipoConduta; titulo: string; conteudo: Prescricao; nome: string }>(tx, "select c.tipo, c.titulo, c.conteudo, p.nome from app.conduta c join app.paciente p on p.id = c.paciente_id where c.id = $1 and c.arquivado_em is null", id);
  if (emBranco(c.tipo, c.titulo, c.conteudo)) throw new Error("nao_encontrado");
  return { titulo: c.titulo, paciente: c.nome, data: hoje(), assinar: true, blocos: [{ t: "nota", texto: TIPO_CONDUTA[c.tipo] }, ...(c.tipo === "orientacao" ? emBlocos(c.conteudo.texto) : [{ t: "lista", itens: linhas(c.tipo, c.conteudo) } as Bloco])] };
}
export async function montarRegistro(tx: Consultavel, id: string): Promise<Folha> {
  const r = await um<Record<"titulo" | "data" | "relatado" | "medido" | "hipotese" | "conduta" | "retomar" | "estado" | "origem" | "nome", string>>(tx, "select r.titulo, r.data::text, r.relatado, r.medido, r.hipotese, r.conduta, r.retomar, r.estado, r.origem, p.nome from app.registro_clinico r join app.paciente p on p.id = r.paciente_id where r.id = $1", id);
  const parte = (n: string, t: string): Bloco[] => (t.trim() ? [{ t: "titulo", texto: n }, ...emBlocos(t)] : []);
  return { titulo: r.titulo, paciente: r.nome, data: dataBR(r.data), assinar: r.estado === "revisado", comIA: r.origem === "ia", blocos: [...(r.estado === "revisado" ? [] : [{ t: "nota", texto: "RASCUNHO. Registro ainda não revisado." } as Bloco]),
    ...parte("O que foi dito", r.relatado), ...parte("O que foi medido", r.medido), ...parte("Hipóteses e avaliação", r.hipotese), ...parte("Conduta", r.conduta), ...parte("Retomar na próxima", r.retomar)] };
}
export async function montarReceita(tx: Consultavel, id: string): Promise<Folha> {
  const r = await um<{ nome: string; rendimento: string; porcao: string | null; preparo: string; ingredientes: { id: string; gramas: number; medida: string }[] }>(tx, "select nome, rendimento, porcao, preparo, ingredientes from app.receita where id = $1", id);
  const { base } = await ingredientesDe(tx, [id]);
  return { titulo: r.nome, paciente: null, data: hoje(), blocos: [{ t: "nota", texto: `Rende ${num(Number(r.rendimento))} ${r.porcao || "porções"}` }, { t: "titulo", texto: "Ingredientes" },
    { t: "lista", itens: r.ingredientes.map((i) => `${base[i.id]?.nome ?? ""}: ${i.medida ? `${i.medida} (${num(i.gramas, 0)} g)` : `${num(i.gramas, 0)} g`}`) }, { t: "titulo", texto: "Preparo" }, ...emBlocos(r.preparo)] };
}
