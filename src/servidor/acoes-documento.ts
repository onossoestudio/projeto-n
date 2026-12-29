"use server";
import { randomInt } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { dataBR, dataISO } from "@/comum";
import { conteudoInicial, TIPO_MODELO, type TipoModelo } from "@/nucleo/biblioteca";
import { CATEGORIAS, TEXTOS, preencher, type Categoria } from "@/nucleo/documentos";
import { ANAMNESES } from "@/nucleo/modelos-iniciais";
import { LICENCIADOS, montarLicenciado } from "@/nucleo/licenciados";
import { QUESTIONARIOS } from "@/nucleo/questionarios";
import { caixa, id, ler, traduzir, type Estado } from "./acao";
import { dados } from "./contexto";

export async function novoDocumento(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ paciente: id, comeco: z.string().max(60) }), form);
  if ("erro" in r) return r;
  let novo = "";
  try {
    novo = await dados(async (tx, q) => {
      const p = (await tx.query<{ nome: string }>("select nome from app.paciente where id = $1", [r.valor.paciente])).rows[0];
      if (!p) throw new Error("nao_encontrado");
      let categoria: Categoria = "livre", titulo = "Documento", texto = "";
      if (Object.hasOwn(CATEGORIAS, r.valor.comeco)) { categoria = r.valor.comeco as Categoria; titulo = CATEGORIAS[categoria]; texto = TEXTOS[categoria]; }
      else {
        const m = (await tx.query<{ tipo: string; nome: string; conteudo: { texto?: string } }>("select tipo, nome, conteudo from app.modelo where id = $1 and tipo in ('documento', 'pedido_exames')", [id.parse(r.valor.comeco)])).rows[0];
        if (!m) throw new Error("nao_encontrado");
        titulo = m.nome; texto = String(m.conteudo.texto ?? "");
        if (m.tipo === "pedido_exames") { categoria = "pedido_exames"; texto = `Solicito para {paciente} os exames abaixo.\n\n${texto.split("\n").filter((l) => l.trim()).map((l) => `- ${l.replace(/^[-•*]\s*/, "")}`).join("\n")}\n\nIndicação: [indicação].`; }
      }
      const final = preencher(texto, { paciente: p.nome, data: dataBR(dataISO(new Date())), profissional: q.nome });
      return (await tx.query<{ id: string }>("insert into app.documento (consultorio_id, criado_por, paciente_id, categoria, titulo, texto) values ($1,$2,$3,$4,$5,$6) returning id", [q.consultorioId, q.usuarioId, r.valor.paciente, categoria, titulo, final])).rows[0]!.id;
    });
  } catch (e) { return traduzir(e); }
  revalidatePath("/", "layout");
  redirect(`/pacientes/${r.valor.paciente}/documentos/${novo}`);
}
const LETRAS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export async function mudarDocumento(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ id, passo: z.enum(["emitir", "anular"]) }), form);
  if ("erro" in r) return r;
  try {
    await dados((tx) => r.valor.passo === "emitir"
      ? tx.query("select app.emitir_documento($1, $2)", [r.valor.id, Array.from({ length: 12 }, () => LETRAS[randomInt(LETRAS.length)]).join("")])
      : tx.query("select app.anular_documento($1)", [r.valor.id]));
  } catch (e) { return traduzir(e); }
  revalidatePath("/", "layout");
  return { ok: r.valor.passo === "emitir" ? "Documento emitido." : "Documento anulado." };
}
export async function anexarAssinado(documento: string, arquivo: string): Promise<Estado> {
  const r = z.object({ d: id, a: id }).safeParse({ d: documento, a: arquivo });
  if (!r.success) return { erro: "Arquivo inválido." };
  try { await dados((tx) => tx.query("select app.anexar_assinado($1, $2)", [r.data.d, r.data.a])); } catch (e) { return traduzir(e); }
  revalidatePath("/", "layout");
  return { ok: "PDF assinado guardado." };
}
export async function novoModelo(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ tipo: z.enum(Object.keys(TIPO_MODELO) as [TipoModelo]), nome: z.string().trim().min(2, "Dê um nome ao modelo.").max(120) }), form);
  if ("erro" in r) return r;
  let novo = "";
  try {
    novo = await dados(async (tx, q) => (await tx.query<{ id: string }>("insert into app.modelo (consultorio_id, criado_por, tipo, nome, conteudo) values ($1,$2,$3,$4,$5) returning id", [q.consultorioId, q.usuarioId, r.valor.tipo, r.valor.nome, JSON.stringify(conteudoInicial(r.valor.tipo))])).rows[0]!.id);
  } catch (e) { return traduzir(e); }
  revalidatePath("/", "layout");
  redirect(`/biblioteca/modelos/${novo}`);
}
/** Copia modelos prontos para a biblioteca. Quem já tem um com o mesmo nome não recebe outro. */
async function trazer(tipo: "anamnese" | "questionario", lista: typeof ANAMNESES): Promise<Estado> {
  try {
    const n = await dados(async (tx, q) => {
      let n = 0;
      for (const a of lista) n += (await tx.query("insert into app.modelo (consultorio_id, criado_por, tipo, nome, perfil, conteudo) select $1,$2,$6,$3,$4,$5 where not exists (select 1 from app.modelo where tipo = $6 and nome = $3 and arquivado_em is null) returning id", [q.consultorioId, q.usuarioId, a.nome, a.perfil, JSON.stringify({ perguntas: a.perguntas }), tipo])).rows.length;
      return n;
    });
    revalidatePath("/", "layout");
    return { ok: n ? `${n === 1 ? "1 modelo adicionado" : `${n} modelos adicionados`}.` : "Você já tem todos." };
  } catch (e) { return traduzir(e); }
}
export async function trazerAnamneses(_: Estado): Promise<Estado> { return trazer("anamnese", ANAMNESES); }
export async function trazerQuestionarios(_: Estado): Promise<Estado> { return trazer("questionario", QUESTIONARIOS); }
/** O texto só entra pela mão de quem tem a autorização. O app confere a contagem e os pontos, e guarda de onde veio a licença. */
export async function receberLicenciado(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ chave: z.enum(LICENCIADOS.map((l) => l.chave) as [string, ...string[]]), texto: z.string().trim().min(10, "Cole o texto oficial.").max(30000), licenca: z.string().trim().min(3, "Informe o número, a data ou o e-mail da autorização.").max(300), confirmo: caixa }), form);
  if ("erro" in r) return r;
  const v = r.valor, l = LICENCIADOS.find((x) => x.chave === v.chave)!, m = montarLicenciado(l, v.texto);
  if (!v.confirmo) return { erro: "Confirme que você tem a autorização para usar este questionário." };
  if ("erro" in m) return m;
  let novo = "";
  try {
    novo = await dados(async (tx, q) => {
      if (q.funcao !== "nutricionista") throw new Error("sem_permissao");
      return (await tx.query<{ id: string }>("insert into app.modelo (consultorio_id, criado_por, tipo, nome, perfil, conteudo) values ($1,$2,'questionario',$3,$4,$5) returning id", [q.consultorioId, q.usuarioId, l.nome, l.perfil, JSON.stringify({ perguntas: m.perguntas, licenca: { referencia: v.licenca, em: dataISO(new Date()) } })])).rows[0]!.id;
    });
  } catch (e) { return traduzir(e); }
  revalidatePath("/", "layout");
  redirect(`/biblioteca/modelos/${novo}`);
}
