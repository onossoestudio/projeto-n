"use server";
import { erroTelefone } from "@/nucleo/telefone";
import { createHash, randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { FUSO, cpfValido, dataBR, pacientesDoCSV, telefone } from "@/comum";
import { comoUsuario } from "@/db/conexao";
import { alterar, caixa, data, id, ler, opcional, traduzir, type Estado } from "./acao";
import { banco } from "./banco";
import { abertas, fechadas } from "@/nucleo/equipe";
import { VERSAO_SIGILO } from "@/nucleo/sigilo";
import { TIPOS_AUTORIZACAO } from "@/nucleo/termos";
import { emailLigado, enviarEmail } from "./email";
import type { DadosAbertura } from "@/nucleo/abertura";
import { NOME_FUNCAO, acesso, dados, dispensada, pessoa, podeAbrir, sessao, type Funcao } from "./contexto";

export async function criarConsultorio(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({
    nome: z.string().trim().min(2, "Informe o nome do consultório.").max(120),
    registro: z.string().trim().min(3, "Informe o registro no conselho.").max(30),
  }), form);
  if ("erro" in r) return r;
  const u = await pessoa();
  if (!podeAbrir(u.email)) return { erro: "Este sistema está em teste fechado. Para entrar em uma equipe, use o link do convite." };
  try {
    await comoUsuario(await banco(), { usuarioId: u.id }, (tx) => tx.query("select app.criar_consultorio($1, $2)", [r.valor.nome, r.valor.registro]));
  } catch (e) { return traduzir(e); }
  redirect("/");
}

export async function convidar(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({
    nome: z.string().trim().min(2, "Informe o nome.").max(120),
    email: z.email("E-mail inválido.").max(254),
    funcao: z.enum(["secretaria", "estagiaria"]),
    termino: opcional(data),
  }), form);
  if ("erro" in r) return r;
  if (r.valor.funcao === "estagiaria" && !r.valor.termino) return { erro: "Informe até quando vai o estágio." };
  const codigo = randomBytes(32).toString("base64url");
  try {
    await dados((tx) => tx.query("select app.criar_convite($1, $2, $3, $4, $5, $6, $7)",
      [r.valor.email, r.valor.funcao, r.valor.termino, createHash("sha256").update(codigo).digest("hex"), r.valor.nome, fechadas(r.valor.funcao, form.getAll("pode").map(String)), abertas(r.valor.funcao, form.getAll("abre").map(String))]));
  } catch (e) { return traduzir(e); }
  revalidatePath("/equipe");
  const link = `${process.env.APP_URL}/convite#${codigo}`, quem = await acesso();
  // O convite já existe: se o e-mail falhar, o link na tela continua valendo.
  const foi = await enviarEmail(r.valor.email, `Convite para a equipe de ${quem.consultorio}`, `Olá, ${r.valor.nome}.\n${quem.nome} convidou você para a equipe de ${quem.consultorio}, como ${NOME_FUNCAO[r.valor.funcao].toLowerCase()}.\nAbra o link em até 7 dias:\n${link}\nUse uma conta com este mesmo e-mail. Se você não esperava este convite, ignore.`, quem.consultorio).then(() => true, () => false);
  return { ok: foi && emailLigado() ? "Convite enviado por e-mail. Se preferir, copie o link: ele vale por 7 dias e aparece uma única vez." : "Convite criado. Envie o link só para essa pessoa. Ele vale por 7 dias e aparece uma única vez.", link };
}
/** Marca e função para a abertura. Vazio para quem ainda não trabalha em um consultório: essa pessoa segue pelo caminho comum. */
export async function abertura(): Promise<DadosAbertura | null> {
  const u = await sessao();
  if (!u || (!u.twoFactorEnabled && !(await dispensada(u.id)))) return null;
  const b = await banco(), a = await comoUsuario(b, { usuarioId: u.id }, async (tx) => (await tx.query<{ consultorio_id: string; consultorio: string; funcao: Funcao }>("select * from app.meus_acessos()")).rows[0]);
  if (!a) return null;
  const m = await comoUsuario(b, { usuarioId: u.id, consultorioId: a.consultorio_id }, async (tx) => (await tx.query<{ fonte: string; logo: string | null }>("select fonte, logo_id logo from app.consultorio")).rows[0]);
  return m ? { funcao: a.funcao, consultorio: a.consultorio, logo: m.logo, fonte: m.fonte } : null;
}
/** Recebe o código do link ou, para quem já entrou com o e-mail convidado, o id do convite. */
export async function aceitarConvite(codigo: string, aceitou: boolean): Promise<Estado> {
  const peloLink = /^[\w-]{43}$/.test(codigo);
  if (!peloLink && !id.safeParse(codigo).success) return { erro: "Este convite não vale para a sua conta. Peça um novo à nutricionista." };
  const u = await pessoa();
  try {
    await comoUsuario(await banco(), { usuarioId: u.id }, (tx) =>
      tx.query(peloLink ? "select app.aceitar_convite($1, $2)" : "select app.aceitar_meu_convite($1, $2)", [peloLink ? createHash("sha256").update(codigo).digest("hex") : codigo, aceitou === true ? VERSAO_SIGILO : null]));
  } catch (e) { return traduzir(e); }
  redirect("/");
}
export async function cancelarConvite(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ id }), form);
  if ("erro" in r) return r;
  try { await dados((tx) => tx.query("select app.cancelar_convite($1)", [r.valor.id])); } catch (e) { return traduzir(e); }
  revalidatePath("/equipe");
  return { ok: "Convite cancelado." };
}
export async function encerrarAcesso(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ id }), form);
  if ("erro" in r) return r;
  try { await dados((tx) => tx.query("select app.encerrar_acesso($1)", [r.valor.id])); } catch (e) { return traduzir(e); }
  revalidatePath("/equipe");
  return { ok: "Acesso encerrado." };
}

const Paciente = z.object({
  nome: z.string().trim().min(2, "Informe o nome.").max(120),
  como_chamar: opcional(z.string().trim().max(60)),
  nascimento: opcional(data.refine((d) => d > "1900-01-01" && d <= new Date().toISOString().slice(0, 10), "Data de nascimento inválida.")),
  sexo: opcional(z.enum(["feminino", "masculino"])),
  email: opcional(z.email("E-mail inválido.").max(254)),
  telefone: opcional(z.string().transform(telefone).superRefine((t, c) => { const message = erroTelefone(t) || (t ? "" : "Informe o telefone com DDD."); if (message) c.addIssue({ code: "custom", message }); })),
  anotacao_administrativa: opcional(z.string().trim().max(2000, "Anotação longa demais.")),
  aceita_whatsapp: caixa,
  recusa_estagiaria: caixa,
});
export async function salvarPaciente(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(Paciente.extend({ id: opcional(id) }), form);
  if ("erro" in r) return r;
  const p = r.valor;
  const v = [p.nome, p.como_chamar, p.nascimento, p.sexo, p.email, p.telefone, p.anotacao_administrativa, p.aceita_whatsapp, p.recusa_estagiaria];
  let destino = p.id;
  try {
    await dados(async (tx, quem) => {
      const { rows } = p.id
        ? await tx.query<{ id: string }>(`update app.paciente set nome=$1, como_chamar=$2, nascimento=$3, sexo=$4, email=$5, telefone=$6,
            anotacao_administrativa=$7, aceita_whatsapp=$8, recusa_estagiaria=$9 where id=$10 returning id`, [...v, p.id])
        : await tx.query<{ id: string }>(`insert into app.paciente (nome, como_chamar, nascimento, sexo, email, telefone,
            anotacao_administrativa, aceita_whatsapp, recusa_estagiaria, consultorio_id, criado_por)
            values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning id`, [...v, quem.consultorioId, quem.usuarioId]);
      if (!rows[0]) throw new Error("sem_permissao");
      destino = rows[0].id;
    });
  } catch (e) { return traduzir(e); }
  if (!p.id) redirect(`/pacientes/${destino}`);
  revalidatePath("/", "layout");
  return { ok: "Dados salvos." };
}
const UmCampo = Paciente.omit({ aceita_whatsapp: true, recusa_estagiaria: true }).extend({
  cpf: opcional(z.string().transform((v) => v.replace(/\D/g, "")).refine(cpfValido, "CPF inválido.")),
  endereco: opcional(z.string().trim().max(300, "Endereço longo demais.")),
});
/** Muda um campo do cadastro. O nome da coluna vem desta lista, nunca da pessoa. */
export async function salvarCampo(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ id, campo: z.enum(Object.keys(UmCampo.shape) as [keyof typeof UmCampo.shape]), valor: z.string().max(2000) }), form);
  if ("erro" in r) return r;
  const { campo } = r.valor, v = UmCampo.shape[campo].safeParse(r.valor.valor);
  if (!v.success) return { erro: v.error.issues[0]!.message };
  try { await dados((tx) => alterar(tx, `update app.paciente set ${campo} = $2 where id = $1 returning id`, [r.valor.id, v.data])); } catch (e) { return traduzir(e); }
  revalidatePath("/", "layout");
  return { ok: "Salvo." };
}
export async function salvarPermissoes(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ id, aceita_whatsapp: caixa, aceita_email: caixa, recusa_estagiaria: caixa }), form);
  if ("erro" in r) return r;
  try { await dados((tx) => alterar(tx, "update app.paciente set aceita_whatsapp = $2, recusa_estagiaria = $3, aceita_email = $4 where id = $1 returning id", [r.valor.id, r.valor.aceita_whatsapp, r.valor.recusa_estagiaria, r.valor.aceita_email])); } catch (e) { return traduzir(e); }
  revalidatePath("/", "layout");
  return { ok: "Autorizações salvas." };
}
export async function arquivarPaciente(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ id, arquivar: z.enum(["sim", "nao"]) }), form);
  if ("erro" in r) return r;
  try {
    await dados(async (tx) => {
      const { rows } = await tx.query("update app.paciente set arquivado_em = case when $2::boolean then now() end where id = $1 returning id", [r.valor.id, r.valor.arquivar === "sim"]);
      if (!rows[0]) throw new Error("sem_permissao");
    });
  } catch (e) { return traduzir(e); }
  revalidatePath("/", "layout");
  return { ok: r.valor.arquivar === "sim" ? "Paciente arquivado." : "Paciente reativado." };
}
/** Leva a ficha para a Lixeira. O banco só deixa a nutricionista e encerra o acesso ao aplicativo na mesma hora. */
export async function excluirPaciente(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ id }), form);
  if ("erro" in r) return r;
  try { await dados((tx) => alterar(tx, "update app.paciente set arquivado_em = coalesce(arquivado_em, now()), excluido_em = now() where id = $1 and excluido_em is null returning id", [r.valor.id])); } catch (e) { return traduzir(e); }
  revalidatePath("/", "layout");
  return { ok: "Paciente na Lixeira. Dá para restaurar por lá." };
}
/** Muda vários pacientes de uma vez. Quem tem consulta marcada não é arquivado, e a resposta diz quantos ficaram de fora. */
export async function mudarVarios(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ que: z.enum(["arquivar", "reativar", "por", "tirar"]), etiqueta: opcional(z.string().trim().max(40, "Etiqueta: máximo 40 letras.").regex(/^[^,]+$/, "Use uma etiqueta por vez, sem vírgula.")) }), form);
  const ids = z.array(z.uuid()).min(1, "Escolha pelo menos um paciente.").max(1000).safeParse(form.getAll("id"));
  if ("erro" in r) return r;
  if (!ids.success) return { erro: ids.error.issues[0]!.message };
  const { que, etiqueta } = r.valor, unicos = [...new Set(ids.data)];
  if ((que === "por" || que === "tirar") && !etiqueta) return { erro: "Escreva a etiqueta." };
  const SQL = {
    arquivar: "update app.paciente p set arquivado_em = now() where id = any($1) and arquivado_em is null and not exists (select 1 from app.consulta c where c.paciente_id = p.id and c.situacao in ('agendada', 'confirmada') and c.fim > now()) returning id",
    reativar: "update app.paciente set arquivado_em = null where id = any($1) and arquivado_em is not null and excluido_em is null returning id",
    por: "update app.paciente set tags = case when $2::text = any(tags) then tags else tags || $2::text end where id = any($1) and (cardinality(tags) < 12 or $2::text = any(tags)) returning id",
    tirar: "update app.paciente set tags = array_remove(tags, $2::text) where id = any($1) returning id",
  }[que];
  let n = 0;
  try { n = await dados(async (tx) => (await tx.query(SQL, que === "arquivar" || que === "reativar" ? [unicos] : [unicos, etiqueta])).rows.length); } catch (e) { return traduzir(e); }
  const fora = unicos.length - n, um = n === 1;
  if (!n) return { erro: que === "arquivar" ? "Ninguém foi arquivado. Cancele antes as consultas marcadas." : "Nada mudou." };
  revalidatePath("/", "layout");
  const feito = { arquivar: um ? "paciente arquivado" : "pacientes arquivados", reativar: um ? "paciente reativado" : "pacientes reativados", por: um ? "paciente com a etiqueta" : "pacientes com a etiqueta", tirar: um ? "paciente sem a etiqueta" : "pacientes sem a etiqueta" }[que];
  return { ok: `${n} ${feito}.${fora ? ` ${fora} ${fora === 1 ? "ficou" : "ficaram"} de fora${que === "arquivar" ? ", com consulta marcada" : que === "por" ? ", já com 12 etiquetas" : ""}.` : ""}` };
}
export async function importarPacientes(_: Estado, form: FormData): Promise<Estado> {
  const arquivo = form.get("arquivo");
  if (!(arquivo instanceof File) || !arquivo.size) return { erro: "Escolha um arquivo CSV." };
  if (arquivo.size > 900_000) return { erro: "Arquivo acima de 900 KB. Divida em partes." };
  const bytes = await arquivo.arrayBuffer();
  let texto: string;
  try { texto = new TextDecoder("utf-8", { fatal: true }).decode(bytes); } catch { texto = new TextDecoder("windows-1252").decode(bytes); }
  const { validas, problemas } = pacientesDoCSV(texto);
  if (problemas.length) return { erro: `Nada foi importado. ${problemas.slice(0, 5).join(" ")}${problemas.length > 5 ? ` E mais ${problemas.length - 5}.` : ""}` };
  if (!validas.length) return { erro: "O arquivo não tem pacientes." };
  if (validas.length > 1000) return { erro: "Importe até 1.000 pacientes por vez." };
  let novos = 0;
  try {
    novos = await dados(async (tx, quem) => (await tx.query(
      `insert into app.paciente (consultorio_id, criado_por, nome, email, telefone, nascimento)
       select $1::uuid, $2::text, l.nome, l.email, l.telefone, l.nascimento
         from jsonb_to_recordset($3::text::jsonb) as l(nome text, email text, telefone text, nascimento date)
        where not exists (select 1 from app.paciente p where p.excluido_em is null and lower(p.nome) = lower(l.nome)
          and p.nascimento is not distinct from l.nascimento and p.telefone is not distinct from l.telefone)
       returning id`, [quem.consultorioId, quem.usuarioId, JSON.stringify(validas)])).rows.length);
  } catch (e) { return traduzir(e); }
  revalidatePath("/pacientes");
  const iguais = validas.length - novos;
  return { ok: `${novos} ${novos === 1 ? "paciente importado" : "pacientes importados"}.${iguais ? ` ${iguais} já existiam e ficaram de fora.` : ""}` };
}

const Horario = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Horário inválido.");
const Marcacao = z.object({
  tipo: z.enum(["primeira", "retorno", "avaliacao"]),
  modalidade: z.enum(["presencial", "online"]),
  dia: data, de: Horario, ate: Horario,
  link: opcional(z.url({ protocol: /^https$/, error: "O link precisa começar com https://" }).max(500)),
  observacao: opcional(z.string().trim().max(500, "Observação longa demais.")),
  servico: opcional(id),
});
const minutos = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3));
const duracaoErrada = (de: string, ate: string) => { const d = minutos(ate) - minutos(de); return d <= 0 ? "O fim precisa ser depois do início." : d < 10 || d > 240 ? "A consulta precisa ter de 10 minutos a 4 horas." : null; };
export async function marcarConsulta(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(Marcacao.extend({ paciente: z.uuid("Escolha o paciente.") }), form);
  if ("erro" in r) return r;
  const c = r.valor, erro = duracaoErrada(c.de, c.ate);
  if (erro) return { erro };
  try {
    await dados((tx, quem) => tx.query(
      `insert into app.consulta (consultorio_id, criado_por, paciente_id, tipo, modalidade, inicio, fim, link_chamada, observacao, servico_id)
       values ($1, $2, $3, $4, $5, ($6::text)::timestamp at time zone $8::text, ($7::text)::timestamp at time zone $8::text, $9, $10, $11)`,
      [quem.consultorioId, quem.usuarioId, c.paciente, c.tipo, c.modalidade, `${c.dia} ${c.de}`, `${c.dia} ${c.ate}`, FUSO, c.modalidade === "online" ? c.link : null, c.observacao, c.servico]));
  } catch (e) { return traduzir(e); }
  revalidatePath("/", "layout");
  return { ok: `Consulta marcada para ${dataBR(c.dia)}, às ${c.de}.` };
}
/** Remarca ou corrige. Mudar o horário pede nova confirmação do paciente. */
export async function editarConsulta(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(Marcacao.extend({ id }), form);
  if ("erro" in r) return r;
  const c = r.valor, erro = duracaoErrada(c.de, c.ate);
  if (erro) return { erro };
  try {
    await dados((tx) => alterar(tx, `update app.consulta set tipo = $2, modalidade = $3, link_chamada = $4, observacao = $5, servico_id = $9, inicio = x.i, fim = x.f,
        situacao = case when situacao = 'confirmada' and inicio <> x.i then 'agendada' else situacao end
      from (select ($6::text)::timestamp at time zone $8::text i, ($7::text)::timestamp at time zone $8::text f) x
      where id = $1 and situacao in ('agendada', 'confirmada') returning id`,
      [c.id, c.tipo, c.modalidade, c.modalidade === "online" ? c.link : null, c.observacao, `${c.dia} ${c.de}`, `${c.dia} ${c.ate}`, FUSO, c.servico]));
  } catch (e) { return traduzir(e); }
  revalidatePath("/", "layout");
  return { ok: "Consulta atualizada." };
}
export async function mudarConsulta(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ id, situacao: z.enum(["confirmada", "realizada", "faltou", "cancelada"]) }), form);
  if ("erro" in r) return r;
  try {
    await dados(async (tx) => {
      if (r.valor.situacao === "realizada") return void (await tx.query("select app.encerrar_consulta($1)", [r.valor.id]));
      const { rows } = await tx.query("update app.consulta set situacao = $2 where id = $1 returning id", [r.valor.id, r.valor.situacao]);
      if (!rows[0]) throw new Error("sem_permissao");
    });
  } catch (e) { return traduzir(e); }
  revalidatePath("/", "layout");
  return { ok: { confirmada: "Consulta confirmada.", realizada: "Consulta encerrada.", faltou: "Falta registrada.", cancelada: "Consulta cancelada." }[r.valor.situacao] };
}
export async function bloquearHorario(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ dia: data, de: Horario, ate: Horario, motivo: opcional(z.string().trim().max(120)) }), form);
  if ("erro" in r) return r;
  const b = r.valor;
  if (b.ate <= b.de) return { erro: "O fim precisa ser depois do início." };
  try {
    await dados((tx, quem) => tx.query(
      `insert into app.bloqueio_agenda (consultorio_id, criado_por, motivo, inicio, fim)
       values ($1, $2, $3, ($4::text)::timestamp at time zone $6::text, ($5::text)::timestamp at time zone $6::text)`,
      [quem.consultorioId, quem.usuarioId, b.motivo, `${b.dia} ${b.de}`, `${b.dia} ${b.ate}`, FUSO]));
  } catch (e) { return traduzir(e); }
  revalidatePath("/", "layout");
  return { ok: `Horário bloqueado em ${dataBR(b.dia)}, das ${b.de} às ${b.ate}.` };
}
export async function liberarHorario(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ id }), form);
  if ("erro" in r) return r;
  try { await dados((tx) => alterar(tx, "delete from app.bloqueio_agenda where id = $1 returning id", [r.valor.id])); } catch (e) { return traduzir(e); }
  revalidatePath("/", "layout");
  return { ok: "Horário liberado." };
}

/** Um registro só para as quatro autorizações. O que foi marcado passa a valer, o que foi desmarcado é revogado e o resto não muda. */
export async function registrarTermo(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ paciente: id, meio: z.enum(["assinado", "verbal"]), responsavel: opcional(z.string().trim().min(2).max(120)) }), form), marcados = z.array(z.enum(TIPOS_AUTORIZACAO)).max(4).safeParse(form.getAll("tipo"));
  if ("erro" in r) return r;
  if (!marcados.success) return { erro: "Autorização inválida." };
  const t = r.valor;
  let mudou = false;
  try {
    await dados(async (tx, quem) => {
      const { rows } = await tx.query<{ menor: boolean | null }>("select nascimento > current_date - interval '16 years' menor from app.paciente where id = $1 for update", [t.paciente]);
      if (!rows[0]) throw new Error("sem_permissao");
      const vale = new Set((await tx.query<{ tipo: string }>("select tipo from app.termo_aceite where paciente_id = $1 and revogado_em is null", [t.paciente])).rows.map((x) => x.tipo));
      const novos = [...new Set(marcados.data)].filter((x) => !vale.has(x)), fora = [...vale].filter((x) => !(marcados.data as string[]).includes(x));
      if (novos.length && rows[0].menor === null) throw new Error("falta_nascimento");
      if (novos.length && rows[0].menor && !t.responsavel) throw new Error("falta_responsavel");
      if (fora.length) await tx.query("update app.termo_aceite set revogado_em = now() where paciente_id = $1 and tipo = any($2) and revogado_em is null", [t.paciente, fora]);
      if (novos.length) await tx.query(
        `insert into app.termo_aceite (consultorio_id, paciente_id, tipo, versao, meio, responsavel_nome, registrado_por)
         select $1::uuid, $2::uuid, x, '2026-12-unico', $4::text, $5::text, $6::text from unnest($3::text[]) x`, [quem.consultorioId, t.paciente, novos, t.meio, t.responsavel, quem.usuarioId]);
      mudou = novos.length + fora.length > 0;
    });
  } catch (e) { return traduzir(e); }
  revalidatePath(`/pacientes/${t.paciente}`, "layout");
  return { ok: mudou ? "Autorizações atualizadas." : "Nada mudou." };
}

export async function criarTarefa(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({
    titulo: z.string().trim().min(2, "Escreva a tarefa.").max(160),
    para: z.enum(["nutricionista", "secretaria", "estagiaria"]),
    paciente: opcional(id), prazo: opcional(data),
  }), form);
  if ("erro" in r) return r;
  const t = r.valor;
  try {
    await dados((tx, quem) => tx.query(
      "insert into app.tarefa (consultorio_id, criado_por, titulo, destinada_a, paciente_id, prazo) values ($1,$2,$3,$4,$5,$6)",
      [quem.consultorioId, quem.usuarioId, t.titulo, t.para, t.paciente, t.prazo]));
  } catch (e) { return traduzir(e); }
  revalidatePath("/", "layout");
  return { ok: "Tarefa criada." };
}
export async function concluirTarefa(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ id }), form);
  if ("erro" in r) return r;
  try { await dados((tx) => alterar(tx, "update app.tarefa set concluida_em = coalesce(concluida_em, now()) where id = $1 returning id", [r.valor.id])); } catch (e) { return traduzir(e); }
  revalidatePath("/", "layout");
  return {};
}
export async function salvarConsultorio(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ nome: z.string().trim().min(2).max(120), registro: z.string().trim().min(3).max(30) }), form);
  if ("erro" in r) return r;
  try {
    await dados(async (tx, quem) => {
      const { rows } = await tx.query("update app.consultorio set nome=$1, registro_profissional=$2 where id=$3 returning id", [r.valor.nome, r.valor.registro, quem.consultorioId]);
      if (!rows[0]) throw new Error("sem_permissao");
    });
  } catch (e) { return traduzir(e); }
  revalidatePath("/", "layout");
  return { ok: "Dados salvos." };
}
