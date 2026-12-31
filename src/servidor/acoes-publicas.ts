"use server";
import { TIPOS_AUTORIZACAO, type Autorizacao } from "@/nucleo/termos";
import { erroTelefone } from "@/nucleo/telefone";
import { z } from "zod";
import { instante, dataValida, telefone } from "@/comum";
import { Respostas, vazia, type Pergunta } from "@/nucleo/formulario";
import { pixCopiaCola } from "@/nucleo/pix";
import { renderSVG } from "uqr";
import { ler, opcional, traduzir, type Estado } from "./acao";
import { criarPagina, pagamentoLigado } from "./pagamento";
import { codigoValido, dentroDoLimite, publico, resumo } from "./publico";

export type Aberto = { consultorio: string; profissional: string; registro: string; paciente: string; usado: boolean };
export type PreConsulta = Aberto & { titulo?: string; perguntas?: Pergunta[] };
export type DocumentoAberto = Aberto & { titulo?: string; texto?: string; codigo?: string; aceito_em?: string | null; aceito_nome?: string | null; autorizacoes?: Autorizacao[] | null; aceito_autorizacoes?: Autorizacao[] | null };
export type Cobranca = Aberto & { descricao?: string; valor?: number; vencimento?: string; pago?: boolean; copia?: string; qr?: string; online?: boolean };
export type Pesquisa = Aberto & { motivo?: "consulta" | "programa" };
export type ChamadaAberta = Aberto & { inicio?: string; fim?: string; aberta?: boolean };
export type Vaga = { consultorio: string; inicio: string; fim: string; modalidade: string; expira_em: string; aberta: boolean; aceita: boolean };

/** O código chega no corpo do pedido, nunca no endereço, para não ficar em registros de acesso. */
export async function abrirLink<T extends Aberto>(codigo: string, tipo: "pre_consulta" | "documento" | "chamada" | "pagamento" | "pesquisa"): Promise<T | null> {
  if (!codigoValido(codigo) || !["pre_consulta", "documento", "chamada", "pagamento", "pesquisa"].includes(tipo) || !(await dentroDoLimite("abrir", 120))) return null;
  const v = await publico(async (tx) => (await tx.query<{ v: (T & { pix?: { chave: string } | null }) | null }>("select app.publico_abrir($1, $2) v", [resumo(codigo), tipo])).rows[0]!.v);
  if (!v || tipo !== "pagamento") return v;
  const { pix, ...resto } = v, c = resto as unknown as Cobranca;
  if (pix?.chave && c.valor && !c.pago) { c.copia = pixCopiaCola({ chave: pix.chave, nome: c.profissional, cidade: "" }, Number(c.valor)); c.qr = renderSVG(c.copia, { border: 1 }); }
  c.online = pagamentoLigado() && !!c.valor && !c.pago;
  return c as unknown as T;
}
/** Abre a página do fornecedor. Só vai para fora o valor e o nome do consultório: nada que diga quem é o paciente ou o motivo. */
export async function pagarOnline(codigo: string): Promise<{ url?: string; erro?: string }> {
  if (!pagamentoLigado() || !codigoValido(codigo) || !(await dentroDoLimite("pagar", 20))) return { erro: "Não foi possível abrir o pagamento agora." };
  try {
    const h = resumo(codigo), c = await publico(async (tx) => (await tx.query<{ v: { id: string; valor: number; url: string | null; expira: string; consultorio: string; parcelas: number } | null }>("select app.publico_cobrar($1) v", [h])).rows[0]!.v);
    if (!c) return { erro: "Esta cobrança não está mais aberta. Fale com o consultório." };
    if (c.url) return { url: c.url };
    const p = await criarPagina({ id: c.id, valor: Number(c.valor), expira: new Date(c.expira), titulo: `Atendimento, ${c.consultorio}`, parcelas: c.parcelas });
    await publico((tx) => tx.query("select app.publico_cobranca_pronta($1,$2,$3,$4)", [h, c.id, p.externo, p.url]));
    return { url: p.url };
  } catch (e) { console.error("falha ao abrir pagamento", (e as { code?: string }).code ?? ""); return { erro: "Não foi possível abrir o pagamento agora. Tente de novo ou use o Pix." }; }
}
export async function responderPreConsulta(codigo: string, respostas: unknown): Promise<Estado> {
  const r = Respostas.safeParse(respostas);
  if (!codigoValido(codigo) || !r.success) return { erro: "Confira as respostas." };
  const aberto = await abrirLink<PreConsulta>(codigo, "pre_consulta");
  if (!aberto?.perguntas) return { erro: "Este link não vale mais. Peça outro ao consultório." };
  const ids = new Set(aberto.perguntas.map((p) => p.id)), limpas = Object.fromEntries(Object.entries(r.data).filter(([k]) => ids.has(k)));
  if (!Object.values(limpas).some((x) => !vazia(x))) return { erro: "Responda pelo menos uma pergunta." };
  const falta = aberto.perguntas.find((p) => p.obrigatoria && vazia(limpas[p.id]));
  if (falta) return { erro: `Falta responder: ${falta.texto}` };
  const ok = await publico(async (tx) => (await tx.query<{ v: boolean }>("select app.publico_responder($1, $2) v", [resumo(codigo), JSON.stringify(limpas)])).rows[0]!.v);
  return ok ? { ok: "Respostas enviadas. Obrigado!" } : { erro: "Este link já foi usado." };
}
export async function avaliar(codigo: string, atendimento: number, rotina: number, comentario: string): Promise<Estado> {
  const nota = z.number().int().min(1).max(5), r = z.object({ atendimento: nota, rotina: nota, comentario: z.string().max(1000) }).safeParse({ atendimento, rotina, comentario });
  if (!codigoValido(codigo) || !r.success) return { erro: "Escolha as duas notas." };
  if (!(await dentroDoLimite("avaliar", 20))) return { erro: "Muitas tentativas seguidas. Tente de novo em uma hora." };
  const ok = await publico(async (tx) => (await tx.query<{ v: boolean }>("select app.publico_avaliar($1, $2, $3, $4) v", [resumo(codigo), r.data.atendimento, r.data.rotina, r.data.comentario])).rows[0]!.v);
  return ok ? { ok: "Resposta enviada." } : { erro: "Este link já foi usado ou não vale mais." };
}
export async function aceitarDocumento(codigo: string, nome: string, autorizacoes: Autorizacao[] = []): Promise<Estado> {
  if (!codigoValido(codigo) || typeof nome !== "string" || !/\S+\s+\S+/.test(nome.trim()) || nome.length > 120) return { erro: "Escreva nome e sobrenome." };
  const a = z.array(z.enum(TIPOS_AUTORIZACAO)).max(4).safeParse(autorizacoes); if (!a.success) return { erro: "Autorização inválida." };
  const ok = await publico(async (tx) => (await tx.query<{ v: boolean }>("select app.publico_aceitar($1, $2, $3) v", [resumo(codigo), nome, a.data])).rows[0]!.v);
  return ok ? { ok: "Aceite registrado." } : { erro: "Este link não vale mais ou o documento já foi aceito." };
}
export async function abrirVaga(codigo: string): Promise<Vaga | null> {
  if (!codigoValido(codigo) || !(await dentroDoLimite("abrir", 120))) return null;
  return publico(async (tx) => (await tx.query<{ v: Vaga | null }>("select app.publico_vaga($1) v", [resumo(codigo)])).rows[0]!.v);
}
export async function responderVaga(codigo: string, aceita: boolean): Promise<Estado> {
  if (!codigoValido(codigo)) return { erro: "Este link não vale mais." };
  try {
    const ok = await publico(async (tx) => (await tx.query<{ v: boolean }>("select app.publico_responder_vaga($1, $2) v", [resumo(codigo), aceita === true])).rows[0]!.v);
    return ok ? { ok: aceita ? "Horário confirmado. Até lá!" : "Tudo bem. Você continua na lista de espera." } : { erro: "Este link não vale mais." };
  } catch (e) { return traduzir(e); }
}
export async function pedirHorario(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({
    endereco: z.string().regex(/^[a-z0-9-]{3,60}$/), nome: z.string().trim().min(2, "Informe seu nome.").max(120), telefone: z.string().transform(telefone).superRefine((t, c) => { const message = erroTelefone(t) || (t ? "" : "Informe o telefone com DDD."); if (message) c.addIssue({ code: "custom", message }); }),
    email: opcional(z.email("E-mail inválido.").max(200)), modalidade: z.enum(["presencial", "online"], "Escolha como prefere o atendimento."), quando: z.string("Escolha um horário.").regex(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/, "Escolha um horário."), site: z.string().max(200).optional(),
  }), form);
  if ("erro" in r) return r;
  const v = r.valor, [dia, h] = v.quando.split(" ") as [string, string];
  if (v.site || !dataValida(dia)) return { ok: "Pedido enviado. O consultório confirma com você." }; // campo invisível preenchido: robô
  if (!(await dentroDoLimite("pedido", 5))) return { erro: "Muitos pedidos seguidos. Tente de novo em uma hora." };
  try {
    const ok = await publico(async (tx) => (await tx.query<{ v: boolean }>("select app.publico_pedir($1,$2,$3,$4,$5,$6) v", [v.endereco, v.nome, v.telefone, v.email, v.modalidade, instante(dia, h)])).rows[0]!.v);
    return ok ? { ok: "Pedido enviado. O horário só vale depois que o consultório confirmar com você." } : { erro: "Este consultório não está recebendo pedidos agora." };
  } catch (e) { return traduzir(e); }
}
