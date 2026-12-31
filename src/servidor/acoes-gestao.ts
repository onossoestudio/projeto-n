"use server";
import { erroTelefone } from "@/nucleo/telefone";
import { createHash, randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { dataISO, instante, somarDias, telefone } from "@/comum";
import type { Consultavel } from "@/db/conexao";
import { abertas, fechadas } from "@/nucleo/equipe";
import { alterar, caixa, data, id, jsonDe, ler, numero, numeroOpcional, opcional, traduzir, type Estado } from "./acao";
import { deposito } from "./arquivos";
import { dados } from "./contexto";

type Quem = { consultorioId: string; usuarioId: string };
async function fazer(ok: string, tarefa: (tx: Consultavel, q: Quem) => Promise<unknown>, extra?: Partial<Estado>): Promise<Estado> {
  try { await dados(tarefa); } catch (e) { return traduzir(e); }
  revalidatePath("/", "layout");
  return { ok, ...extra };
}
const FORMAS = ["pix", "cartao", "dinheiro", "transferencia", "boleto", "outro"] as const;
const dinheiro = (n: string, min = 0.01) => numero(min, 9_999_999, n);
const mes = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Mês inválido.");
const descricao = z.string().trim().min(2, "Descreva com pelo menos 2 letras.").max(160);

const categoria = opcional(z.string().trim().min(2, "Categoria: use pelo menos 2 letras.").max(60, "Categoria: use até 60 letras."));
/** Reaproveita a grafia que já existe, para "aluguel" e "Aluguel" não virarem duas categorias. */
const grafia = async (tx: Consultavel, c: string | null) => c && ((await tx.query<{ c: string }>("select categoria c from (select categoria from app.lancamento union all select categoria from app.custo_fixo) x where lower(btrim(categoria)) = lower($1) limit 1", [c])).rows[0]?.c ?? c);

export async function lancar(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ tipo: z.enum(["entrada", "saida"]), descricao, valor: dinheiro("Valor"), vencimento: data, paciente: opcional(id), pago: caixa, forma: z.enum(FORMAS), categoria }), form);
  if ("erro" in r) return r;
  const v = r.valor;
  if (v.pago && v.vencimento > dataISO(new Date())) return { erro: "Um lançamento já pago não pode ter data futura." };
  return fazer("Lançamento guardado.", async (tx, q) => tx.query("insert into app.lancamento (consultorio_id, criado_por, tipo, descricao, valor, vencimento, paciente_id, pago_em, forma, categoria) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)",
    [q.consultorioId, q.usuarioId, v.tipo, v.descricao, v.valor, v.vencimento, v.tipo === "entrada" ? v.paciente : null, v.pago ? v.vencimento : null, v.pago ? v.forma : null, v.tipo === "saida" ? await grafia(tx, v.categoria) : null]));
}
/** Categoria do custo fixo vale também para os meses dele que já foram pagos. */
export async function categorizar(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ id, alvo: z.enum(["lancamento", "fixo"]), categoria }), form);
  if ("erro" in r) return r;
  const v = r.valor;
  return fazer("Categoria salva.", async (tx) => {
    const c = await grafia(tx, v.categoria);
    if (v.alvo === "lancamento") return alterar(tx, "update app.lancamento set categoria = $2 where id = $1 and tipo = 'saida' returning id", [v.id, c]);
    await alterar(tx, "update app.custo_fixo set categoria = $2 where id = $1 returning id", [v.id, c]);
    await tx.query("update app.lancamento set categoria = $2 where custo_fixo_id = $1", [v.id, c]);
  });
}
export async function marcarCobranca(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ id }), form);
  if ("erro" in r) return r;
  return fazer("Cobrança marcada como enviada.", (tx) => tx.query("select app.marcar_cobranca($1)", [r.valor.id]));
}
/** Guarda ou troca o comprovante. Sem arquivo, tira o que existe. */
export async function guardarComprovante(lancamento: string, arquivo: string | null): Promise<Estado> {
  const r = z.object({ lancamento: id, arquivo: id.nullable() }).safeParse({ lancamento, arquivo });
  if (!r.success) return { erro: "Item inválido." };
  let antigo: string | null = null;
  const e = await fazer(arquivo ? "Comprovante guardado." : "Comprovante apagado.", async (tx) => { antigo = (await tx.query<{ c: string | null }>("select app.guardar_comprovante($1,$2) c", [lancamento, arquivo])).rows[0]!.c; });
  if (!e.erro && antigo) await deposito().apagar(antigo).catch(() => undefined);
  return e;
}
export async function apagarComprovante(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ id }), form);
  return "erro" in r ? r : guardarComprovante(r.valor.id, null);
}
export async function pagar(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ id, dia: data, forma: z.enum(FORMAS) }), form);
  if ("erro" in r) return r;
  return fazer("Pagamento marcado.", (tx) => tx.query("select app.marcar_pagamento($1,$2,$3)", [r.valor.id, r.valor.dia, r.valor.forma]));
}
export async function mudarLancamento(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ id, que: z.enum(["cancelar", "desfazer"]) }), form);
  if ("erro" in r) return r;
  return fazer(r.valor.que === "cancelar" ? "Lançamento cancelado." : "Pagamento desfeito.", (tx) => alterar(tx, r.valor.que === "cancelar"
    ? "update app.lancamento set cancelado_em = now() where id = $1 and cancelado_em is null returning id" : "update app.lancamento set pago_em = null, forma = null where id = $1 returning id", [r.valor.id]));
}
export async function salvarFixo(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ nome: descricao, valor: dinheiro("Valor"), dia: numero(1, 31, "Dia").pipe(z.number().int("Dia: use um número inteiro.")), inicio: mes, categoria }), form);
  if ("erro" in r) return r;
  return fazer("Custo fixo guardado.", async (tx, q) => tx.query("insert into app.custo_fixo (consultorio_id, criado_por, nome, valor, dia, inicio, categoria) values ($1,$2,$3,$4,$5,$6,$7)", [q.consultorioId, q.usuarioId, r.valor.nome, r.valor.valor, r.valor.dia, `${r.valor.inicio}-01`, await grafia(tx, r.valor.categoria)]));
}
export async function encerrarFixo(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ id }), form);
  if ("erro" in r) return r;
  // Meses passados continuam contando. Só deixa de aparecer daqui para a frente.
  return fazer("Custo encerrado a partir do próximo mês.", (tx) => alterar(tx, "update app.custo_fixo set fim = greatest(inicio, (date_trunc('month', now() at time zone 'America/Sao_Paulo') + interval '1 month - 1 day')::date) where id = $1 returning id", [r.valor.id]));
}
/** O custo fixo só vira lançamento quando é pago. Até lá, a tela o calcula. */
export async function pagarFixo(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ id, mes, dia: data, forma: z.enum(FORMAS), valor: dinheiro("Valor") }), form);
  if ("erro" in r) return r;
  const v = r.valor;
  if (v.dia > dataISO(new Date())) return { erro: "O pagamento não pode ter data futura." };
  return fazer("Pagamento marcado.", (tx, q) => alterar(tx, `insert into app.lancamento (consultorio_id, criado_por, tipo, descricao, valor, vencimento, pago_em, forma, custo_fixo_id, mes, categoria)
    select $1, $2, 'saida', c.nome, $3, least(($4::date + c.dia - 1), ($4::date + interval '1 month - 1 day')::date), $5, $6, c.id, $4::date, c.categoria from app.custo_fixo c where c.id = $7 returning id`, [q.consultorioId, q.usuarioId, v.valor, `${v.mes}-01`, v.dia, v.forma, v.id]));
}
/** Cria ou corrige um serviço. O formato não muda depois de criado, porque a agenda depende dele. */
export async function salvarPrograma(_: Estado, form: FormData): Promise<Estado> {
  const inteiro = (a: number, b: number, n: string) => numero(a, b, n).pipe(z.number().int(`${n}: use um número inteiro.`));
  const r = ler(z.object({ id: opcional(id), nome: descricao.max(120), descricao: z.string().trim().max(2000), formato: z.enum(["avulsa", "consultoria", "acompanhamento"]), modalidade: opcional(z.enum(["presencial", "online"])), consultas: inteiro(0, 60, "Consultas"),
    validade: inteiro(1, 730, "Duração"), unidade: z.enum(["meses", "dias"]), intervalo: inteiro(1, 365, "Intervalo"), valor: dinheiro("Valor", 0), parcelas: inteiro(1, 24, "Parcelas"), falta: caixa }), form);
  if ("erro" in r) return r;
  const v = r.valor, meses = v.unidade === "meses";
  if (meses && v.validade > 24) return { erro: "Duração: máximo 24 meses." };
  if (!meses && v.validade < 7) return { erro: "Duração: mínimo 7 dias." };
  const campos = [v.nome, v.descricao, v.modalidade, v.formato === "avulsa" ? 1 : v.consultas, meses ? null : v.validade, meses ? v.validade : null, v.intervalo, v.valor, v.parcelas, v.falta];
  return fazer("Serviço guardado.", (tx, q) => v.id
    ? alterar(tx, `update app.programa set nome = $1, descricao = $2, modalidade = $3, consultas = case when formato = 'avulsa' then 1 else $4::int end, validade_dias = $5, validade_meses = $6, intervalo_dias = $7, valor = $8, parcelas = $9, falta_desconta = $10, atualizado_em = now()
        where id = $11 and arquivado_em is null returning id`, [...campos, v.id])
    : tx.query("insert into app.programa (nome, descricao, modalidade, consultas, validade_dias, validade_meses, intervalo_dias, valor, parcelas, falta_desconta, formato, consultorio_id, criado_por) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)", [...campos, v.formato, q.consultorioId, q.usuarioId]));
}
export async function arquivarPrograma(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ id }), form);
  if ("erro" in r) return r;
  return fazer("Serviço arquivado. Quem já contratou continua igual.", (tx) => alterar(tx, "update app.programa set arquivado_em = now() where id = $1 returning id", [r.valor.id]));
}
export async function contratar(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ programa: z.uuid("Escolha o serviço."), paciente: id, inicio: data, vencimento: data, valor: dinheiro("Valor", 0), parcelas: z.coerce.number().int().min(1).max(24),
    lista: jsonDe(z.array(z.object({ valor: z.number("Confira o valor das parcelas.").min(0.01, "Cada parcela precisa de pelo menos um centavo.").max(9_999_999), vencimento: data, entrada: z.boolean().default(false) })).max(25)) }), form);
  if ("erro" in r) return r;
  const v = r.valor;
  if (v.valor > 0 && !v.lista.length) return { erro: "Confira a entrada e as parcelas: cada uma precisa de pelo menos um centavo." };
  return fazer(v.valor > 0 ? "Serviço contratado e parcelas criadas." : "Serviço contratado, sem cobrança.", (tx) => tx.query("select app.contratar_programa($1,$2,$3,$4,$5,$6,$7)", [v.programa, v.paciente, v.inicio, v.parcelas, v.valor, v.vencimento, v.valor > 0 ? JSON.stringify(v.lista) : null]));
}
/** O que já venceu continua devido. Só as parcelas futuras podem sair junto. */
export async function encerrarPrograma(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ id, parcelas: caixa }), form);
  if ("erro" in r) return r;
  return fazer(`Serviço encerrado.${r.valor.parcelas ? " As parcelas a vencer foram canceladas." : ""} O que já foi entregue ao paciente continua disponível.`, async (tx) => {
    await alterar(tx, "update app.programa_paciente set encerrado_em = now() where id = $1 and encerrado_em is null returning id", [r.valor.id]);
    if (r.valor.parcelas) await tx.query("update app.lancamento set cancelado_em = now() where programa_paciente_id = $1 and pago_em is null and cancelado_em is null and vencimento >= $2::date", [r.valor.id, dataISO(new Date())]);
  });
}

const lista = (form: FormData, k: string) => form.getAll(k).map(String);
export async function entrarNaEspera(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ paciente: z.uuid("Escolha o paciente."), tipo: z.enum(["primeira", "retorno", "avaliacao"]), modalidade: opcional(z.enum(["presencial", "online"])), observacao: opcional(z.string().trim().max(300)) }), form);
  if ("erro" in r) return r;
  const dias = lista(form, "dias").map(Number).filter((d) => d >= 0 && d <= 6), turnos = lista(form, "turnos").filter((t) => ["manha", "tarde", "noite"].includes(t)), v = r.valor;
  return fazer("Paciente na lista de espera.", (tx, q) => tx.query("insert into app.lista_espera (consultorio_id, criado_por, paciente_id, tipo, modalidade, dias, turnos, observacao) values ($1,$2,$3,$4,$5,$6,$7,$8)", [q.consultorioId, q.usuarioId, v.paciente, v.tipo, v.modalidade, dias, turnos, v.observacao]));
}
export async function sairDaEspera(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ id }), form);
  if ("erro" in r) return r;
  return fazer("Paciente fora da lista.", (tx) => alterar(tx, "update app.lista_espera set saiu_em = now() where id = $1 returning id", [r.valor.id]));
}
export async function oferecerVaga(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ espera: z.uuid("Escolha quem recebe a vaga."), dia: data, hora: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Horário inválido."), duracao: z.coerce.number().int().min(10).max(240), modalidade: z.enum(["presencial", "online"]), prazo: z.coerce.number().int().min(10).max(2880) }), form);
  if ("erro" in r) return r;
  const v = r.valor, inicio = instante(v.dia, v.hora), fim = new Date(inicio.getTime() + v.duracao * 6e4), codigo = randomBytes(24).toString("base64url");
  return fazer("Vaga reservada para esta pessoa até o prazo. Envie o link.", (tx) => tx.query("select app.oferecer_vaga($1,$2,$3,$4,$5,$6)", [v.espera, inicio, fim, v.modalidade, v.prazo, createHash("sha256").update(codigo).digest("hex")]), { link: `${process.env.APP_URL}/vaga#${codigo}` });
}
export async function responderOferta(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ id, que: z.enum(["aceitou", "recusou", "cancelar"]) }), form);
  if ("erro" in r) return r;
  const { que } = r.valor;
  return fazer({ aceitou: "Consulta confirmada na agenda.", recusou: "Recusa registrada. A vaga pode ir para outra pessoa.", cancelar: "Oferta cancelada." }[que],
    (tx) => que === "cancelar" ? tx.query("select app.cancelar_oferta($1)", [r.valor.id]) : tx.query("select app.responder_oferta($1,$2)", [r.valor.id, que === "aceitou"]));
}
export async function adiarRetorno(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ paciente: id, dias: z.coerce.number().int().min(1).max(365) }), form);
  if ("erro" in r) return r;
  return fazer("Fora da fila até a nova data.", (tx, q) => tx.query("insert into app.retorno_adiado (paciente_id, consultorio_id, criado_por, ate) values ($1,$2,$3,$4) on conflict (paciente_id) do update set ate = excluded.ate, criado_por = excluded.criado_por",
    [r.valor.paciente, q.consultorioId, q.usuarioId, somarDias(dataISO(new Date()), r.valor.dias)]));
}
export async function novoInteressado(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ nome: z.string().trim().min(2, "Informe o nome.").max(120), telefone: opcional(z.string().transform(telefone).superRefine((t, c) => { const message = erroTelefone(t) || (t ? "" : "Informe o telefone com DDD."); if (message) c.addIssue({ code: "custom", message }); })), email: opcional(z.email("E-mail inválido.").max(200)),
    origem: z.enum(["indicacao", "instagram", "site", "busca", "whatsapp", "outro"]), recado: opcional(z.string().trim().max(1000)) }), form);
  if ("erro" in r) return r;
  const v = r.valor;
  return fazer("Contato guardado.", (tx, q) => tx.query("insert into app.interessado (consultorio_id, criado_por, nome, telefone, email, origem, recado) values ($1,$2,$3,$4,$5,$6,$7)", [q.consultorioId, q.usuarioId, v.nome, v.telefone, v.email, v.origem, v.recado]));
}
export async function mudarInteressado(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ id, que: z.enum(["respondido", "desistiu", "virou_paciente"]) }), form);
  if ("erro" in r) return r;
  if (r.valor.que !== "virou_paciente") return fazer("Contato atualizado.", (tx) => alterar(tx, "update app.interessado set situacao = $2, respondido_em = coalesce(respondido_em, now()) where id = $1 returning id", [r.valor.id, r.valor.que]));
  return fazer("Paciente cadastrado a partir do contato.", async (tx, q) => {
    const i = (await tx.query<{ nome: string; telefone: string | null; email: string | null }>("select nome, telefone, email from app.interessado where id = $1 and paciente_id is null", [r.valor.id])).rows[0];
    if (!i) throw new Error("nao_encontrado");
    const p = (await tx.query<{ id: string }>("insert into app.paciente (consultorio_id, criado_por, nome, telefone, email) values ($1,$2,$3,$4,$5) returning id", [q.consultorioId, q.usuarioId, i.nome, i.telefone, i.email])).rows[0]!;
    await alterar(tx, "update app.interessado set situacao = 'virou_paciente', paciente_id = $2, respondido_em = coalesce(respondido_em, now()) where id = $1 returning id", [r.valor.id, p.id]);
  });
}
export async function ligarFamilia(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ paciente: id, outro: z.uuid("Escolha a pessoa."), papel: z.enum(["dependente", "responsavel"]), parentesco: z.string().trim().min(2, "Informe o parentesco.").max(40), paga: caixa }), form);
  if ("erro" in r) return r;
  const v = r.valor, [resp, dep] = v.papel === "dependente" ? [v.paciente, v.outro] : [v.outro, v.paciente];
  if (resp === dep) return { erro: "Escolha outra pessoa." };
  return fazer("Vínculo criado.", (tx, q) => tx.query("insert into app.vinculo_familiar (consultorio_id, criado_por, responsavel_id, dependente_id, parentesco, paga) values ($1,$2,$3,$4,$5,$6)", [q.consultorioId, q.usuarioId, resp, dep, v.parentesco, v.paga]));
}
export async function desligarFamilia(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ id }), form);
  if ("erro" in r) return r;
  return fazer("Vínculo removido.", (tx) => alterar(tx, "delete from app.vinculo_familiar where id = $1 returning id", [r.valor.id]));
}
/** Regras do cartão, guardadas para quando houver fornecedor. Hoje nada é cobrado com elas. */
export async function salvarCartao(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ parcelas: z.coerce.number().int().min(1).max(12), taxa: z.enum(["consultorio", "paciente"]) }), form);
  if ("erro" in r) return r;
  return fazer("Regras do cartão salvas. A cobrança ainda não está ligada.", (tx) => alterar(tx, "update app.consultorio set regras = regras || $1::jsonb returning id", [JSON.stringify({ cartao: r.valor })]));
}
export async function salvarRegras(_: Estado, form: FormData): Promise<Estado> {
  const preco = (n: string) => numeroOpcional(0, 99999, n);
  const r = ler(z.object({ retorno: z.coerce.number().int().min(7, "Retorno: mínimo 7 dias.").max(365), primeira: preco("Primeira consulta"), consulta_retorno: preco("Retorno"), avaliacao: preco("Avaliação") }), form);
  if ("erro" in r) return r;
  const v = r.valor;
  return fazer("Regras salvas.", (tx) => alterar(tx, "update app.consultorio set regras = regras || $1::jsonb returning id", [JSON.stringify({ retorno_dias: v.retorno, precos: { primeira: v.primeira, retorno: v.consulta_retorno, avaliacao: v.avaliacao } })]));
}
export async function salvarTags(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ paciente: id, tags: z.string().max(600) }), form);
  if ("erro" in r) return r;
  const tags = [...new Set(r.valor.tags.split(",").map((t) => t.trim().slice(0, 40)).filter(Boolean))].slice(0, 12);
  return fazer("Etiquetas salvas.", (tx) => alterar(tx, "update app.paciente set tags = $2 where id = $1 returning id", [r.valor.paciente, tags]));
}
export async function restringir(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ membro: id, funcao: z.enum(["secretaria", "estagiaria"]) }), form);
  if ("erro" in r) return r;
  return fazer("Permissões salvas.", (tx) => tx.query("select app.definir_restricoes($1, $2, $3)", [r.valor.membro, fechadas(r.valor.funcao, lista(form, "pode")), abertas(r.valor.funcao, lista(form, "abre"))]));
}
