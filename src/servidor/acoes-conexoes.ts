"use server";
import { revalidatePath } from "next/cache";
import { IDS_FONTE } from "@/nucleo/identidade";
import { z } from "zod";
import { FUSO, dataBR, dataISO, primeiroNome, reais, somarDias } from "@/comum";
import type { Consultavel } from "@/db/conexao";
import { lerICS } from "@/nucleo/agenda";
import { UFS } from "@/nucleo/lugares";
import { chavePix } from "@/nucleo/pix";
import { cobranca, opiniao } from "@/nucleo/voz";
import { alterar, Aviso, caixa, id, ler, opcional, traduzir, type Estado } from "./acao";
import { acesso, dados } from "./contexto";
import { vozDe } from "./cuidados";
import { pagamentoLigado } from "./pagamento";
import { novoCodigo, resumo } from "./publico";
import { enviarWhatsapps, textoLembrete } from "./rotinas";
import { whatsappLigado } from "./whatsapp";

type Quem = { consultorioId: string; usuarioId: string };
async function fazer(ok: string, tarefa: (tx: Consultavel, q: Quem) => Promise<unknown>, extra?: Partial<Estado>): Promise<Estado> {
  try { await dados(tarefa); } catch (e) { return traduzir(e); }
  revalidatePath("/", "layout");
  return { ok, ...extra };
}
const CAMINHO = { pre_consulta: "responder", documento: "aceitar", chamada: "chamada", pagamento: "pagar", pesquisa: "opiniao" } as const;
const HORAS = { pre_consulta: 24 * 14, documento: 24 * 14, chamada: 24 * 3, pagamento: 24 * 30, pesquisa: 24 * 14 } as const;
export async function criarLink(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ paciente: id, tipo: z.enum(["pre_consulta", "documento", "chamada", "pagamento"]), alvo: z.uuid("Escolha o que enviar.") }), form);
  if ("erro" in r) return r;
  const { paciente, tipo, alvo } = r.valor, codigo = novoCodigo();
  const horas = tipo !== "chamada" ? HORAS[tipo] : null;
  return fazer("Link pronto. Ele aparece uma única vez: copie e envie só para o paciente.", async (tx) => {
    // A ficha arquivada não abre link: ele já nasceria sem valer.
    if ((await tx.query("select 1 from app.paciente where id = $1 and arquivado_em is not null", [paciente])).rows[0]) throw new Error("paciente_arquivado");
    // O link da chamada vale até um dia depois da consulta.
    const h = horas ?? Math.min(720, Math.max(24, Math.ceil(((await tx.query<{ fim: Date }>("select fim from app.consulta where id = $1", [alvo])).rows[0]?.fim.getTime() ?? 0) - Date.now()) / 36e5 + 24));
    await tx.query("select app.criar_link($1,$2,$3,$4,$5)", [paciente, tipo, alvo, resumo(codigo), Math.ceil(h)]);
  }, { link: `${process.env.APP_URL}/${CAMINHO[tipo]}#${codigo}` });
}
export type Cobranca = { erro?: string; texto?: string; telefone?: string | null; evitar?: string; nota?: string; /** Já existe um link valendo, que não foi trocado. */ temLink?: boolean };
/** Mensagem pronta para cobrar. Um link novo cancela o anterior, e por isso só nasce sozinho quando não há outro valendo. */
export async function prepararCobranca(lancamento: string, novo: boolean): Promise<Cobranca> {
  const r = z.object({ lancamento: id, novo: z.boolean() }).safeParse({ lancamento, novo });
  if (!r.success) return { erro: "Item inválido." };
  type C = { paciente_id: string; descricao: string; valor: string; vencimento: string; nome: string; como_chamar: string | null; telefone: string | null; aceita_whatsapp: boolean; arquivado: boolean; r_nome: string | null; r_chamar: string | null; r_telefone: string | null; r_aceita: boolean | null; recebe: boolean; tem_link: boolean };
  try {
    return await dados(async (tx) => {
      // Quem paga é o responsável, quando a família foi ligada assim na ficha.
      const c = (await tx.query<C>(`select l.paciente_id, l.descricao, l.valor, l.vencimento::text, p.nome, p.como_chamar, p.telefone, p.aceita_whatsapp, p.arquivado_em is not null arquivado,
          f.nome r_nome, f.como_chamar r_chamar, f.telefone r_telefone, f.aceita_whatsapp r_aceita, coalesce((select jsonb_typeof(regras -> 'pix') = 'object' from app.consultorio), false) recebe,
          exists (select 1 from app.link_publico k where k.tipo = 'pagamento' and k.alvo_id = l.id and k.usado_em is null and k.cancelado_em is null and k.expira_em > now()) tem_link
        from app.lancamento l join app.paciente p on p.id = l.paciente_id
        left join lateral (select q.* from app.vinculo_familiar v join app.paciente q on q.id = v.responsavel_id where v.dependente_id = p.id and v.paga order by v.id limit 1) f on true
        where l.id = $1 and l.tipo = 'entrada' and l.pago_em is null and l.cancelado_em is null`, [lancamento])).rows[0];
      if (!c) return { erro: "Este pagamento já foi recebido ou cancelado. Atualize a página." };
      const voz = await vozDe(tx), hoje = dataISO(new Date()), recebe = (c.recebe || pagamentoLigado()) && !c.arquivado, faz = recebe && (novo || !c.tem_link), codigo = novoCodigo();
      if (faz) await tx.query("select app.criar_link($1,'pagamento',$2,$3,$4)", [c.paciente_id, lancamento, resumo(codigo), HORAS.pagamento]);
      const quem = c.r_nome ? { nome: c.r_nome, como_chamar: c.r_chamar } : c, tel = c.r_nome ? c.r_telefone : c.telefone, aceita = c.r_nome ? c.r_aceita : c.aceita_whatsapp;
      return { evitar: voz.evitar, telefone: aceita ? tel : null, temLink: recebe && !faz,
        texto: cobranca({ nome: primeiroNome(quem), descricao: c.descricao, de: c.r_nome ? primeiroNome(c) : null, valor: reais(c.valor), vencimento: dataBR(c.vencimento), quando: c.vencimento < hoje ? "atraso" : c.vencimento === hoje ? "hoje" : "antes", link: faz ? `${process.env.APP_URL}/${CAMINHO.pagamento}#${codigo}` : null }, voz),
        nota: [c.r_nome && `Quem paga é ${c.r_nome}.`, !tel ? "Falta o telefone no cadastro." : !aceita && "Não autorizou contato por WhatsApp.", !recebe && !c.arquivado && "Para a mensagem levar um link de pagamento, cadastre a chave Pix em Ajustes."].filter(Boolean).join(" ") };
    });
  } catch (e) { return { erro: traduzir(e).erro }; }
}
/** Mensagem com o link da pesquisa. O banco confere se a consulta aconteceu ou o serviço terminou. */
export async function prepararOpiniao(alvo: string): Promise<Cobranca> {
  if (!id.safeParse(alvo).success) return { erro: "Item inválido." };
  try {
    return await dados(async (tx) => {
      const p = (await tx.query<{ id: string; nome: string; como_chamar: string | null; telefone: string | null; aceita_whatsapp: boolean; motivo: "consulta" | "programa" }>(`select p.id, p.nome, p.como_chamar, p.telefone, p.aceita_whatsapp, x.motivo from (
          select paciente_id, 'consulta' motivo from app.consulta where id = $1 union all select paciente_id, 'programa' from app.programa_paciente where id = $1) x join app.paciente p on p.id = x.paciente_id where p.arquivado_em is null`, [alvo])).rows[0];
      if (!p) return { erro: "Este atendimento não está mais disponível. Atualize a página." };
      const voz = await vozDe(tx), codigo = novoCodigo();
      await tx.query("select app.criar_link($1,'pesquisa',$2,$3,$4)", [p.id, alvo, resumo(codigo), HORAS.pesquisa]);
      return { evitar: voz.evitar, telefone: p.aceita_whatsapp ? p.telefone : null, texto: opiniao(primeiroNome(p), p.motivo, `${process.env.APP_URL}/${CAMINHO.pesquisa}#${codigo}`, voz),
        nota: !p.telefone ? "Falta o telefone no cadastro." : !p.aceita_whatsapp ? "Não autorizou contato por WhatsApp." : "" };
    });
  } catch (e) { return { erro: traduzir(e).erro }; }
}
export async function lerSatisfacao(_: Estado): Promise<Estado> { return fazer("Respostas marcadas como lidas.", (tx) => tx.query("update app.satisfacao set lida_em = now() where lida_em is null")); }
export async function cancelarLink(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ id }), form);
  if ("erro" in r) return r;
  return fazer("Link cancelado.", (tx) => tx.query("select app.cancelar_link($1)", [r.valor.id]));
}
export async function responderPedido(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ id, que: z.enum(["confirmar", "recusar"]), paciente: opcional(id), tipo: z.enum(["primeira", "retorno", "avaliacao"]).default("primeira") }), form);
  if ("erro" in r) return r;
  const v = r.valor;
  return v.que === "recusar" ? fazer("Pedido recusado. Avise a pessoa.", (tx) => tx.query("select app.recusar_pedido($1)", [v.id]))
    : fazer("Consulta marcada. Confirme com a pessoa.", (tx) => tx.query("select app.confirmar_pedido($1,$2,$3)", [v.id, v.paciente, v.tipo]));
}

const Turnos = z.array(z.object({ dia: z.number().int().min(0).max(6), de: z.string().regex(/^\d{2}:\d{2}$/), ate: z.string().regex(/^\d{2}:\d{2}$/) }));
export async function salvarPagina(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ endereco: z.string().trim().toLowerCase().regex(/^[a-z0-9](-?[a-z0-9]){2,58}$/, "Endereço: use letras sem acento, números e hífen, com 3 a 59 caracteres."), cidade: opcional(z.string().trim().max(80)), uf: opcional(z.enum(UFS as [string])),
    areas: z.string().max(600), apresentacao: z.string().trim().max(3000), duracao: z.coerce.number().int().min(20).max(180), antecedencia: z.coerce.number().int().min(1).max(336), publicada: caixa, na_busca: caixa, aceita_pedidos: caixa }), form);
  if ("erro" in r) return r;
  const v = r.valor, turnos: unknown[] = [];
  for (let dia = 0; dia < 7; dia++) for (const n of [1, 2]) {
    const de = String(form.get(`de-${dia}-${n}`) ?? ""), ate = String(form.get(`ate-${dia}-${n}`) ?? "");
    if (!de && !ate) continue;
    if (!de || !ate || ate <= de) return { erro: "Horários: preencha início e fim, com o fim depois do início." };
    turnos.push({ dia, de, ate });
  }
  const t = Turnos.safeParse(turnos), modalidades = form.getAll("modalidades").map(String).filter((m) => m === "presencial" || m === "online");
  if (!t.success) return { erro: "Confira os horários." };
  if (v.aceita_pedidos && (!t.data.length || !modalidades.length)) return { erro: "Para receber pedidos, informe os horários e pelo menos um tipo de atendimento." };
  const areas = [...new Set(v.areas.split(",").map((a) => a.trim().slice(0, 60)).filter(Boolean))].slice(0, 12);
  return fazer(v.publicada ? "Página salva e publicada." : "Página salva. Ela ainda não está publicada.", (tx, q) => tx.query(`insert into app.pagina_publica (consultorio_id, criado_por, endereco, cidade, uf, areas, modalidades, apresentacao, horarios, duracao, antecedencia_horas, publicada, na_busca, aceita_pedidos)
    values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) on conflict (consultorio_id) do update set endereco = excluded.endereco, cidade = excluded.cidade, uf = excluded.uf, areas = excluded.areas, modalidades = excluded.modalidades, apresentacao = excluded.apresentacao,
      horarios = excluded.horarios, duracao = excluded.duracao, antecedencia_horas = excluded.antecedencia_horas, publicada = excluded.publicada, na_busca = excluded.na_busca, aceita_pedidos = excluded.aceita_pedidos`,
    [q.consultorioId, q.usuarioId, v.endereco, v.cidade, v.uf, areas, modalidades, v.apresentacao, JSON.stringify(t.data), v.duracao, v.antecedencia, v.publicada, v.na_busca, v.aceita_pedidos]));
}
export async function salvarPix(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ chave: z.string().trim().max(77), nome: z.string().trim().max(25, "Nome: máximo 25 letras."), cidade: z.string().trim().max(15, "Cidade: máximo 15 letras.") }), form);
  if ("erro" in r) return r;
  const v = r.valor, chave = v.chave ? chavePix(v.chave) : null;
  if (v.chave && !chave) return { erro: "Chave Pix inválida. Telefone começa com +55." };
  if (chave && (!v.nome || !v.cidade)) return { erro: "Informe o nome de quem recebe e a cidade." };
  return fazer(chave ? "Pix salvo. Teste com um valor baixo antes de usar com pacientes." : "Pix removido.", (tx) => alterar(tx, "update app.consultorio set regras = regras || $1::jsonb returning id", [JSON.stringify({ pix: chave ? { chave, nome: v.nome, cidade: v.cidade } : null })]));
}
export async function salvarMarca(_: Estado, form: FormData): Promise<Estado> {
  const t = (n: number) => opcional(z.string().trim().max(n)), arquivo = opcional(z.uuid());
  const r = ler(z.object({ nome_profissional: t(120), contato: t(300), endereco: t(300), rodape: z.string().trim().max(300), logo: arquivo, assinatura: arquivo, fonte: z.enum(IDS_FONTE), paisagem: caixa, quebrar: caixa, marcaDagua: caixa }), form);
  if ("erro" in r) return r;
  const v = r.valor;
  return fazer("Marca salva.", (tx) => alterar(tx, `update app.consultorio set nome_profissional = $1, contato = $2, endereco = $3, folha = $4,
      logo_id = (select id from app.arquivo where id = $5 and categoria = 'marca'), assinatura_id = (select id from app.arquivo where id = $6 and categoria = 'marca'), fonte = $7 returning id`,
    [v.nome_profissional, v.contato, v.endereco, JSON.stringify({ paisagem: v.paisagem, quebrar: v.quebrar, marcaDagua: v.marcaDagua, rodape: v.rodape }), v.logo, v.assinatura, v.fonte]));
}

// ---------------------------------------------------------------- mensagens
/** Cria os lembretes de amanhã. Repetir não duplica: o banco aceita um por consulta. */
export async function ligarLembretes(_: Estado, form: FormData): Promise<Estado> {
  const ligar = form.get("ligar") === "sim";
  return fazer(ligar ? "Lembrete automático ligado." : "Lembrete automático desligado.", (tx) => alterar(tx, "update app.consultorio set regras = regras || jsonb_build_object('lembrete_automatico', $1::boolean) returning id", [ligar]));
}
export async function prepararLembretes(_: Estado): Promise<Estado> {
  let n = 0;
  return fazer("Lembretes preparados.", async (tx, q) => {
    const amanha = somarDias(dataISO(new Date()), 1);
    const l = (await tx.query<{ id: string; paciente_id: string; nome: string; como_chamar: string | null; inicio: Date; canal: string }>(`select c.id, c.paciente_id, p.nome, p.como_chamar, c.inicio, k.canal from app.consulta c join app.paciente p on p.id = c.paciente_id cross join (values ('whatsapp'), ('email')) k(canal)
      where c.situacao in ('agendada', 'confirmada') and c.inicio > now() and (c.inicio at time zone $1)::date <= $2::date and case k.canal when 'email' then p.aceita_email and p.email is not null else p.aceita_whatsapp and p.telefone is not null end and p.arquivado_em is null and not p.demonstracao
        and not exists (select 1 from app.mensagem m where m.consulta_id = c.id and m.assunto = 'lembrete' and m.canal = k.canal and m.situacao <> 'cancelada')`, [FUSO, amanha])).rows;
    for (const c of l) {
      n += (await tx.query("insert into app.mensagem (consultorio_id, criado_por, paciente_id, consulta_id, assunto, canal, texto) values ($1,$2,$3,$4,'lembrete',$5,$6) returning id", [q.consultorioId, q.usuarioId, c.paciente_id, c.id, c.canal, textoLembrete(c, c.canal)])).rows.length;
    }
  }).then((e) => (e.ok ? { ok: n ? `${n} ${n === 1 ? "lembrete na fila" : "lembretes na fila"}.` : "Nenhum lembrete novo para hoje ou amanhã." } : e));
}
/** Enquanto não houver conta comercial da Meta, o envio é simulado e a tela diz isso. */
export async function enviarFila(_: Estado): Promise<Estado> {
  if (whatsappLigado()) {
    try {
      if ((await acesso()).funcao === "estagiaria") throw new Error("sem_permissao");
      const c = await enviarWhatsapps();
      revalidatePath("/", "layout");
      if (c.falhas) return { erro: `${c.enviadas} enviadas e ${c.falhas} com falha. Veja a lista abaixo.` };
      return { ok: c.enviadas ? `${c.enviadas} ${c.enviadas === 1 ? "mensagem enviada" : "mensagens enviadas"}.` : "A fila está vazia." };
    } catch (e) { return traduzir(e); }
  }
  let n = 0;
  const e = await fazer("ok", async (tx) => { n = (await tx.query("update app.mensagem set situacao = 'simulada', enviada_em = now(), tentativas = tentativas + 1 where canal = 'whatsapp' and situacao = 'na_fila' and enviar_em <= now() returning id")).rows.length; });
  return e.erro ? e : { ok: n ? `${n} ${n === 1 ? "envio simulado" : "envios simulados"}. Nada saiu do app.` : "A fila está vazia." };
}
export async function cancelarMensagem(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ id }), form);
  if ("erro" in r) return r;
  return fazer("Mensagem cancelada.", (tx) => alterar(tx, "update app.mensagem set situacao = 'cancelada' where id = $1 and situacao = 'na_fila' returning id", [r.valor.id]));
}

// ---------------------------------------------------------------- agenda externa
export async function mudarAgendaExterna(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ que: z.enum(["criar", "desligar"]), mostra_nome: caixa }), form);
  if ("erro" in r) return r;
  if (r.valor.que === "desligar") return fazer("Endereço desligado. Quem assinava deixa de receber.", (tx) => alterar(tx, "update app.agenda_externa set saida_hash = null where consultorio_id = app.consultorio_atual() returning id", []));
  const codigo = novoCodigo();
  return fazer("Endereço criado. O anterior, se havia, parou de funcionar.", (tx, q) => tx.query("insert into app.agenda_externa (consultorio_id, criado_por, saida_hash, mostra_nome) values ($1,$2,$3,$4) on conflict (consultorio_id) do update set saida_hash = excluded.saida_hash, mostra_nome = excluded.mostra_nome",
    [q.consultorioId, q.usuarioId, resumo(codigo), r.valor.mostra_nome]), { link: `${process.env.APP_URL}/api/agenda/${codigo}.ics` });
}
export async function lerAgendaGoogle(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ que: z.enum(["ler", "remover"]), url: opcional(z.string().trim().max(500).regex(/^https:\/\/calendar\.google\.com\/calendar\/ical\/\S+\.ics$/, "Cole o endereço secreto no formato iCal, que começa com https://calendar.google.com/calendar/ical/")) }), form);
  if ("erro" in r) return r;
  if (r.valor.que === "remover") return fazer("Leitura desligada e bloqueios importados removidos.", async (tx) => { await tx.query("delete from app.bloqueio_agenda where externo_uid is not null"); await alterar(tx, "update app.agenda_externa set entrada_url = null, lida_em = null where consultorio_id = app.consultorio_atual() returning id", []); });
  try {
    const url = r.valor.url ?? (await dados(async (tx) => (await tx.query<{ entrada_url: string | null }>("select entrada_url from app.agenda_externa")).rows[0]?.entrada_url));
    if (!url) return { erro: "Cole o endereço da agenda." };
    // O endereço só pode ser do Google e não segue desvios.
    const resposta = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(10_000), cache: "no-store" }).catch(() => null);
    if (!resposta?.ok) return { erro: "O Google não abriu esse endereço. Copie de novo o endereço secreto." };
    const texto = await resposta.text();
    if (texto.length > 8_000_000 || !texto.startsWith("BEGIN:VCALENDAR")) return { erro: "O endereço não devolveu uma agenda." };
    const agora = new Date(), itens = lerICS(texto, agora, new Date(agora.getTime() + 60 * 864e5));
    let conflitos = 0;
    await dados(async (tx, q) => {
      if (q.funcao !== "nutricionista") throw new Error("sem_permissao");
      await tx.query("delete from app.bloqueio_agenda where externo_uid is not null and fim > now()");
      const consultas = (await tx.query<{ inicio: Date; fim: Date }>("select inicio, fim from app.consulta where situacao in ('agendada','confirmada') and fim > now()")).rows;
      for (const i of itens) {
        // Compromisso que já bate com uma consulta não vira bloqueio: a consulta continua valendo.
        if (consultas.some((c) => c.inicio < i.fim && c.fim > i.inicio)) { conflitos++; continue; }
        await tx.query("insert into app.bloqueio_agenda (consultorio_id, criado_por, inicio, fim, motivo, externo_uid) values ($1,$2,$3,$4,'Agenda do Google',$5) on conflict do nothing", [q.consultorioId, q.usuarioId, i.inicio, i.fim, i.uid]);
      }
      await tx.query("insert into app.agenda_externa (consultorio_id, criado_por, entrada_url, lida_em) values ($1,$2,$3,now()) on conflict (consultorio_id) do update set entrada_url = excluded.entrada_url, lida_em = now()", [q.consultorioId, q.usuarioId, url]);
    });
    revalidatePath("/", "layout");
    return { ok: `${itens.length - conflitos} compromissos viraram bloqueio nos próximos 60 dias.${conflitos ? ` ${conflitos} batem com consultas marcadas: confira na agenda.` : ""}` };
  } catch (e) { return e instanceof Aviso ? { erro: e.message } : traduzir(e); }
}

// ---------------------------------------------------------------- chave do Claude
export async function criarChave(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ nome: z.string().trim().min(2, "Dê um nome à ligação.").max(60), dias: z.coerce.number().int().min(1).max(365) }), form);
  if ("erro" in r) return r;
  const codigo = novoCodigo();
  return fazer("Código criado. Ele aparece uma única vez. Guarde como uma senha.", (tx, q) => tx.query("insert into app.chave_leitura (consultorio_id, criado_por, nome, codigo_hash, expira_em) values ($1,$2,$3,$4,now() + make_interval(days => $5))", [q.consultorioId, q.usuarioId, r.valor.nome, resumo(codigo), r.valor.dias]), { link: codigo });
}
export async function cancelarChave(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ id }), form);
  if ("erro" in r) return r;
  return fazer("Ligação desligada. O código parou de valer.", (tx) => alterar(tx, "update app.chave_leitura set cancelada_em = now() where id = $1 and cancelada_em is null returning id", [r.valor.id]));
}
export async function pausarPedidos(aceita: boolean): Promise<Estado> {
  if (typeof aceita !== "boolean") return { erro: "Pedido inválido." };
  return fazer(aceita ? "Voltou a receber pedidos." : "Pedidos pausados.", async (tx) => {
    const p = (await tx.query<{ ok: boolean }>("select jsonb_array_length(horarios) > 0 and cardinality(modalidades) > 0 ok from app.pagina_publica")).rows[0];
    if (aceita && !p?.ok) throw new Aviso("Antes, informe os horários e o tipo de atendimento em Configurar.");
    await alterar(tx, "update app.pagina_publica set aceita_pedidos = $1 where consultorio_id = app.consultorio_atual() returning consultorio_id", [aceita]);
  });
}
