"use server";
import { opcoesComNotas } from "@/nucleo/checkin";
import { montarRelatorio } from "./relatorio";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { dataBR } from "@/comum";
import type { Consultavel } from "@/db/conexao";
import { Perguntas } from "@/nucleo/formulario";
import { frase, trava } from "@/nucleo/alergia";
import { FREQUENCIA, REACAO } from "@/nucleo/paciente";
import { alterar, Aviso, caixa, data, id, jsonDe, ler, numeroOpcional, opcional, traduzir, type Estado } from "./acao";
import { acesso, dados } from "./contexto";
import { conflitosDaEntrega } from "./cuidados";
import { emailLigado, enviarEmail } from "./email";
import { CAMPOS_DE_PESO, montarAvaliacao, montarDocumento, montarReceita, montarUmaConduta } from "./folhas";
import { montarExame, montarTrocas } from "./entregas";
import { novoCodigo, resumo } from "./publico";
import { despachar } from "./push";

async function fazer(ok: string, tarefa: (tx: Consultavel, q: Awaited<ReturnType<typeof acesso>>) => Promise<unknown>): Promise<Estado> {
  try { await dados(tarefa); } catch (e) { return traduzir(e); }
  // O aviso no celular sai depois da resposta, sem segurar a tela.
  after(() => despachar().catch(() => console.error("falha nos avisos")));
  revalidatePath("/", "layout");
  return { ok };
}
export async function convidarApp(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ paciente: id, email: z.email("E-mail inválido.").max(254), termina: opcional(data) }), form);
  if ("erro" in r) return r;
  const codigo = novoCodigo(), v = r.valor;
  try { await dados((tx) => tx.query("select app.convidar_app($1, $2, $3, $4)", [v.paciente, v.email, resumo(codigo), v.termina])); } catch (e) { return traduzir(e); }
  revalidatePath("/", "layout");
  const link = `${process.env.APP_URL}/app/convite#${codigo}`, quem = await acesso();
  const foi = await enviarEmail(v.email, `Seu espaço com ${quem.consultorio}`, `${quem.nome} abriu um espaço para você acompanhar o seu atendimento.\nAbra o link em até 7 dias:\n${link}\nCrie sua conta com este mesmo e-mail. Funciona no navegador do celular, sem baixar nada. Se você não esperava este convite, ignore.`, quem.consultorio).then(() => true, () => false);
  return { ok: foi && emailLigado() ? "Convite enviado por e-mail. O link também pode ser copiado: vale por 7 dias e aparece uma única vez." : "Convite criado. Envie o link só para o paciente. Ele vale por 7 dias e aparece uma única vez.", link };
}
export async function encerrarApp(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ paciente: id }), form);
  return "erro" in r ? r : fazer("Acesso encerrado. O prontuário continua aqui.", (tx) => tx.query("select app.encerrar_app($1)", [r.valor.paciente]));
}
export async function ajustarApp(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ paciente: id, meta_agua: numeroOpcional(200, 8000, "Meta de água"), mostrar_calorias: caixa, conversa: caixa, tem_acesso: caixa, termina: opcional(data) }), form);
  if ("erro" in r) return r;
  const v = r.valor;
  return fazer("Ajustes salvos.", async (tx, q) => {
    const x = [v.meta_agua === null ? null : Math.round(v.meta_agua), v.mostrar_calorias, v.conversa];
    if (!(await tx.query("update app.ajuste_app set meta_agua = $2, mostrar_calorias = $3, conversa = $4 where paciente_id = $1 returning id", [v.paciente, ...x])).rows.length)
      await tx.query("insert into app.ajuste_app (paciente_id, meta_agua, mostrar_calorias, conversa, consultorio_id, criado_por) values ($1,$2,$3,$4,$5,$6)", [v.paciente, ...x, q.consultorioId, q.usuarioId]);
    if (v.tem_acesso) await tx.query("select app.termino_app($1, $2)", [v.paciente, v.termina]);
  });
}
/** Cada tipo monta a própria versão para o paciente. Depois de entregue, mudar o original não muda o que saiu. */
const MONTAR = {
  documento: async (tx: Consultavel, i: string) => { const folha = await montarDocumento(tx, i); return { titulo: folha.titulo, conteudo: { folha } }; },
  orientacao: async (tx: Consultavel, i: string) => { const folha = await montarUmaConduta(tx, i); return { titulo: folha.titulo, conteudo: { folha } }; },
  receita: async (tx: Consultavel, i: string) => { const folha = await montarReceita(tx, i); return { titulo: folha.titulo, conteudo: { folha } }; },
  relatorio: async (tx: Consultavel, i: string) => { const folha = await montarRelatorio(tx, i); if (!folha.blocos.length) throw new Aviso("O relatório está vazio. Mude o período ou escreva as conquistas."); return { titulo: folha.titulo, conteudo: { folha } }; },
  exame: async (tx: Consultavel, i: string) => { const m = await montarExame(tx, i); if (m.vazio) throw new Aviso("Esta coleta não tem resultado para entregar."); return { titulo: m.titulo, conteudo: m.conteudo }; },
  material: async (tx: Consultavel, i: string) => { const a = (await tx.query<{ nome: string }>("select nome from app.arquivo where id = $1", [i])).rows[0]; if (!a) throw new Error("nao_encontrado"); return { titulo: a.nome.replace(/\.\w{2,4}$/, ""), conteudo: {} }; },
  avaliacao: async (tx: Consultavel, i: string) => {
    const a = (await tx.query<{ data: string; medidas: Record<string, number>; gordura: string | null; metodo: string; protocolo: string | null; sem_peso: boolean | null }>("select data::text, medidas, gordura, metodo, protocolo, (select c.sem_peso from app.cuidado c where c.paciente_id = a.paciente_id) sem_peso from app.avaliacao a where id = $1", [i])).rows[0];
    if (!a) throw new Error("nao_encontrado");
    if (a.metodo === "foto") throw new Aviso("Estimativa por foto não é medida e não vai para o paciente.");
    const medidas = Object.fromEntries(Object.entries(a.medidas).filter(([k]) => !a.sem_peso || !CAMPOS_DE_PESO.includes(k)));
    return { titulo: `Avaliação de ${dataBR(a.data)}`, conteudo: { folha: await montarAvaliacao(tx, i), medidas, data: a.data, gordura: a.gordura === null ? null : Number(a.gordura), metodo: a.metodo, protocolo: a.protocolo } };
  },
};
export async function entregarItem(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ paciente: id, item: z.string().regex(/^(documento|orientacao|receita|material|avaliacao|relatorio|exame):[0-9a-f-]{36}$/, "Escolha o que entregar."), vistos: z.string().max(60000).default(""), motivo: z.string().trim().max(1000).default("") }), form);
  if ("erro" in r) return r;
  const v = r.valor, [tipo, origem] = v.item.split(":") as [keyof typeof MONTAR, string];
  let conferir = "";
  const saida = await fazer("Entregue. Já está no espaço do paciente.", async (tx, q) => {
    if (q.funcao !== "nutricionista") throw new Error("sem_permissao");
    const presos = tipo === "orientacao" || tipo === "receita" ? (await conflitosDaEntrega(tx, v.paciente, tipo, origem)).filter(trava) : [];
    if (presos.length) {
      const chaves = presos.map((c) => c.chave), vistos = new Set(v.vistos.split(/\r?\n/));
      if (v.motivo.length < 5 || chaves.some((c) => !vistos.has(c))) {
        conferir = chaves.join("\n");
        throw new Aviso(`Conflito com alergia da ficha: ${presos.slice(0, 3).map((c) => `${c.alimento} (${frase(c).toLowerCase()})`).join("; ")}. Troque o item ou confirme com o motivo.`);
      }
      await tx.query("insert into app.conferencia_alergia (consultorio_id, criado_por, paciente_id, item, conflitos, descricao, motivo) values ($1,$2,$3,$4,$5,$6,$7)",
        [q.consultorioId, q.usuarioId, v.paciente, v.item, chaves, presos.map((c) => `${c.alimento}, em ${c.onde}. ${frase(c)}.`).join("\n").slice(0, 8000), v.motivo]);
    }
    const m = await MONTAR[tipo](tx, origem);
    await tx.query("select app.entregar($1, $2, $3, $4, $5)", [v.paciente, tipo, origem, m.titulo, JSON.stringify(m.conteudo)]);
  });
  return conferir && saida.erro ? { ...saida, conferir } : saida;
}
/** Lista de substituição da pessoa: uma só, e a nova troca a anterior. */
export async function entregarTrocas(_: Estado, form: FormData): Promise<Estado> {
  const r = z.object({ paciente: id, grupos: z.array(id).min(1, "Marque pelo menos um grupo.").max(60) }).safeParse({ paciente: form.get("paciente"), grupos: form.getAll("grupo") });
  if (!r.success) return { erro: r.error.issues[0]!.message };
  let nota = "";
  const saida = await fazer("Lista entregue. Já está no espaço do paciente.", async (tx, q) => {
    if (q.funcao !== "nutricionista") throw new Error("sem_permissao");
    const m = await montarTrocas(tx, r.data.paciente, r.data.grupos);
    if (!m.conteudo.trocas.length) throw new Aviso("Nenhum grupo marcado ficou com dois alimentos ou mais. Confira os grupos em Biblioteca, Equivalentes.");
    await tx.query("select app.entregar($1, 'substituicao', $1, 'Lista de substituição', $2)", [r.data.paciente, JSON.stringify(m.conteudo)]);
    if (m.fora.length) nota += ` Ficaram de fora pelas alergias da ficha: ${m.fora.join("; ")}.`;
    if (m.conferir.length) nota += ` Confira a lista por causa de: ${m.conferir.join(", ")}.`;
  });
  return saida.ok ? { ok: saida.ok + nota } : saida;
}
export async function mandarRecadoPara(paciente: string, texto: string): Promise<Estado> {
  const r = z.object({ p: id, t: z.string().trim().min(1, "Escreva a mensagem.").max(2000, "Use até 2000 letras.") }).safeParse({ p: paciente, t: texto });
  return r.success ? fazer("Mensagem enviada.", (tx) => tx.query("select app.mandar_recado($1, $2)", [r.data.p, r.data.t])) : { erro: r.error.issues[0]!.message };
}
export async function lerRecadosDe(paciente: string): Promise<void> { if (id.safeParse(paciente).success) await dados((tx) => tx.query("select app.ler_recados($1)", [paciente])).catch(() => undefined); }
export async function reagir(registro: string, reacao: string | null): Promise<Estado> {
  const r = z.object({ i: id, x: z.enum(Object.keys(REACAO) as [string]).nullable() }).safeParse({ i: registro, x: reacao });
  return r.success ? fazer("", (tx) => tx.query("select app.reagir_diario($1, $2)", [r.data.i, r.data.x])) : { erro: "Reação inválida." };
}
export async function comentarDiario(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ id, texto: z.string().trim().min(1, "Escreva o comentário.").max(1000) }), form);
  return "erro" in r ? r : fazer("Comentário enviado ao paciente.", (tx) => tx.query("select app.comentar_diario($1, $2)", [r.valor.id, r.valor.texto]));
}
const Monitor = z.object({
  id: opcional(id), pacientes: jsonDe(z.array(id).min(1, "Escolha pelo menos um paciente.").max(200)), titulo: z.string().trim().min(2, "Dê um nome ao monitoramento.").max(120), frequencia: z.enum(Object.keys(FREQUENCIA) as [string]),
  inicio: data, hora: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Hora inválida."), termino: opcional(data), dias: jsonDe(z.array(z.number().int().min(0).max(6)).max(7)), datas: jsonDe(z.array(data).max(60, "Use até 60 datas.")), email: z.string().optional(), prazo: z.coerce.number().int().min(1).max(720),
  perguntas: jsonDe(Perguntas.min(1, "Escreva pelo menos uma pergunta.").max(60, "Use até 60 perguntas.")),
});
export async function salvarMonitoramento(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(Monitor, form);
  if ("erro" in r) return r;
  const v = r.valor, ps = v.perguntas.map((p) => ({ ...p, texto: p.texto.trim(), ...(p.opcoes && opcoesComNotas(p.opcoes, p.notas)), ...(p.explicar && { explicar: p.explicar.map((o) => o.trim()) }) }))
    // Sobra de outro tipo de resposta não fica guardada.
    .map(({ notas, explicar, unidade, melhor, peso, ...p }) => ({ ...p, ...(p.tipo === "numero" && unidade && { unidade }), ...(["escala", "humor", "sim_nao"].includes(p.tipo) && melhor && { melhor }), ...(peso && peso > 1 && { peso }),
      ...(p.tipo === "unica" && notas?.some((n) => n !== null) && { notas: p.opcoes!.map((_, i) => notas[i] ?? null) }), ...(p.tipo === "unica" && explicar?.some((o) => p.opcoes!.includes(o)) && { explicar: explicar.filter((o) => p.opcoes!.includes(o)) }) }));
  if (ps.some((p) => !p.texto)) return { erro: "Há pergunta sem texto." };
  if (!ps.some((p) => p.tipo !== "titulo")) return { erro: "Escreva pelo menos uma pergunta." };
  if (ps.some((p) => (p.tipo === "unica" || p.tipo === "multipla") && (p.opcoes?.length ?? 0) < 2)) return { erro: "Pergunta de escolha precisa de pelo menos duas opções." };
  if (new Set(ps.map((p) => p.id)).size !== ps.length) return { erro: "Há perguntas repetidas. Remova uma delas." };
  const datas = v.frequencia === "datas" ? [...new Set(v.datas)].sort() : null, dias = v.frequencia === "dias" ? [...new Set(v.dias)].sort() : null;
  if (datas && !datas.length) return { erro: "Escolha pelo menos uma data." };
  if (dias && !dias.length) return { erro: "Marque pelo menos um dia da semana." };
  if (!datas && v.termino && v.termino < v.inicio) return { erro: "O fim precisa ser depois do primeiro envio." };
  const x = [v.titulo, JSON.stringify(ps), v.frequencia, datas?.[0] ?? v.inicio, v.hora, datas || v.frequencia === "uma" ? null : v.termino, v.prazo, dias, datas, v.email === "on"];
  return fazer("Monitoramento salvo.", async (tx, q) => {
    // Só quando a agenda muda o ponto de partida anda. Mudar pergunta não cria nem perde envio.
    if (v.id) await alterar(tx, `update app.monitoramento set titulo = $2, perguntas = $3, vale_desde = case when (frequencia, inicio, hora, dias, datas) is distinct from ($4::text, $5::date, $6::time, $9::smallint[], $10::date[]) then now() else vale_desde end,
      frequencia = $4, inicio = $5, hora = $6, termino = $7, prazo_horas = $8, dias = $9, datas = $10, por_email = $11 where id = $1 and arquivado_em is null returning id`, [v.id, ...x]);
    else for (const p of new Set(v.pacientes)) await tx.query("insert into app.monitoramento (consultorio_id, criado_por, paciente_id, titulo, perguntas, frequencia, inicio, hora, termino, prazo_horas, dias, datas, por_email) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)", [q.consultorioId, q.usuarioId, p, ...x]);
    await tx.query("select app.gerar_envios_daqui()");
  });
}
export async function mudarMonitoramento(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ id, que: z.enum(["pausar", "retomar", "arquivar"]) }), form);
  if ("erro" in r) return r;
  const set = { pausar: "pausado_em = now()", retomar: "pausado_em = null, vale_desde = now()", arquivar: "arquivado_em = now()" }[r.valor.que];
  return fazer({ pausar: "Pausado. Nenhum envio novo sai.", retomar: "Retomado.", arquivar: "Monitoramento encerrado. As respostas continuam aqui." }[r.valor.que], async (tx) => { await alterar(tx, `update app.monitoramento set ${set} where id = $1 returning id`, [r.valor.id]); await tx.query("select app.gerar_envios_daqui()"); });
}
export async function verEnvios(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ ids: jsonDe(z.array(id).max(100)) }), form);
  return "erro" in r ? r : fazer("Marcadas como lidas.", (tx) => tx.query("update app.envio_monitoramento set visto_em = now() where id = any($1::uuid[]) and respondido_em is not null and visto_em is null", [r.valor.ids]));
}
