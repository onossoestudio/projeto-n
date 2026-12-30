"use server";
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
  const r = ler(z.object({ paciente: id, meta_agua: numeroOpcional(200, 8000, "Meta de água"), mostrar_calorias: caixa, tem_acesso: caixa, termina: opcional(data) }), form);
  if ("erro" in r) return r;
  const v = r.valor;
  return fazer("Ajustes salvos.", async (tx, q) => {
    const x = [v.meta_agua === null ? null : Math.round(v.meta_agua), v.mostrar_calorias];
    if (!(await tx.query("update app.ajuste_app set meta_agua = $2, mostrar_calorias = $3 where paciente_id = $1 returning id", [v.paciente, ...x])).rows.length)
      await tx.query("insert into app.ajuste_app (paciente_id, meta_agua, mostrar_calorias, consultorio_id, criado_por) values ($1,$2,$3,$4,$5)", [v.paciente, ...x, q.consultorioId, q.usuarioId]);
    if (v.tem_acesso) await tx.query("select app.termino_app($1, $2)", [v.paciente, v.termina]);
  });
}
/** Cada tipo monta a própria versão para o paciente. Depois de entregue, mudar o original não muda o que saiu. */
const MONTAR = {
  documento: async (tx: Consultavel, i: string) => { const folha = await montarDocumento(tx, i); return { titulo: folha.titulo, conteudo: { folha } }; },
  orientacao: async (tx: Consultavel, i: string) => { const folha = await montarUmaConduta(tx, i); return { titulo: folha.titulo, conteudo: { folha } }; },
  receita: async (tx: Consultavel, i: string) => { const folha = await montarReceita(tx, i); return { titulo: folha.titulo, conteudo: { folha } }; },
  relatorio: async (tx: Consultavel, i: string) => { const folha = await montarRelatorio(tx, i); if (!folha.blocos.length) throw new Aviso("O relatório está vazio. Mude o período ou escreva as conquistas."); return { titulo: folha.titulo, conteudo: { folha } }; },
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
  const r = ler(z.object({ paciente: id, item: z.string().regex(/^(documento|orientacao|receita|material|avaliacao|relatorio):[0-9a-f-]{36}$/, "Escolha o que entregar."), vistos: z.string().max(60000).default(""), motivo: z.string().trim().max(1000).default("") }), form);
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
export async function reagir(registro: string, reacao: string | null): Promise<Estado> {
  const r = z.object({ i: id, x: z.enum(Object.keys(REACAO) as [string]).nullable() }).safeParse({ i: registro, x: reacao });
  return r.success ? fazer("", (tx) => tx.query("select app.reagir_diario($1, $2)", [r.data.i, r.data.x])) : { erro: "Reação inválida." };
}
export async function comentarDiario(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ id, texto: z.string().trim().min(1, "Escreva o comentário.").max(1000) }), form);
  return "erro" in r ? r : fazer("Comentário enviado ao paciente.", (tx) => tx.query("select app.comentar_diario($1, $2)", [r.valor.id, r.valor.texto]));
}
const Monitor = z.object({
  id: opcional(id), paciente: id, titulo: z.string().trim().min(2, "Dê um nome ao monitoramento.").max(120), frequencia: z.enum(Object.keys(FREQUENCIA) as [string]),
  inicio: data, hora: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Hora inválida."), termino: opcional(data), prazo: z.coerce.number().int().min(1).max(720),
  perguntas: jsonDe(Perguntas.min(1, "Escreva pelo menos uma pergunta.").max(60, "Use até 60 perguntas.")),
});
export async function salvarMonitoramento(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(Monitor, form);
  if ("erro" in r) return r;
  const v = r.valor, ps = v.perguntas.map((p) => ({ ...p, texto: p.texto.trim(), ...(p.opcoes && { opcoes: [...new Set(p.opcoes.map((o) => o.trim()).filter(Boolean))] }) }));
  if (ps.some((p) => !p.texto)) return { erro: "Há pergunta sem texto." };
  if (!ps.some((p) => p.tipo !== "titulo")) return { erro: "Escreva pelo menos uma pergunta." };
  if (ps.some((p) => (p.tipo === "unica" || p.tipo === "multipla") && (p.opcoes?.length ?? 0) < 2)) return { erro: "Pergunta de escolha precisa de pelo menos duas opções." };
  if (new Set(ps.map((p) => p.id)).size !== ps.length) return { erro: "Há perguntas repetidas. Remova uma delas." };
  if (v.termino && v.termino < v.inicio) return { erro: "O fim precisa ser depois do primeiro envio." };
  const x = [v.titulo, JSON.stringify(ps), v.frequencia, v.inicio, v.hora, v.termino, v.prazo];
  return fazer("Monitoramento salvo.", async (tx, q) => {
    // Só quando a agenda muda o ponto de partida anda. Mudar pergunta não cria nem perde envio.
    if (v.id) await alterar(tx, `update app.monitoramento set titulo = $2, perguntas = $3, vale_desde = case when (frequencia, inicio, hora) is distinct from ($4::text, $5::date, $6::time) then now() else vale_desde end,
      frequencia = $4, inicio = $5, hora = $6, termino = $7, prazo_horas = $8 where id = $1 and arquivado_em is null returning id`, [v.id, ...x]);
    else await tx.query("insert into app.monitoramento (consultorio_id, criado_por, paciente_id, titulo, perguntas, frequencia, inicio, hora, termino, prazo_horas) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)", [q.consultorioId, q.usuarioId, v.paciente, ...x]);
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
