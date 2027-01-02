import "server-only";
import { timingSafeEqual } from "node:crypto";
import { dataISO, diaLongo, hora, primeiroNome, somarDias } from "@/comum";
import { comoRotina, type Consultavel } from "@/db/conexao";
import { apagarTodos } from "./arquivos";
import { banco } from "./banco";
import { emailLigado, enviarEmail } from "./email";
import { despachar } from "./push";
import { enviarModelo, FalhaWhatsapp, whatsappLigado } from "./whatsapp";

const rotina = async <T>(t: (tx: Consultavel) => Promise<T>) => comoRotina(await banco(), t);
const chaves = async (funcao: "rotina_audios" | "rotina_envios" | "rotina_lixeira") => (await rotina((tx) => tx.query<{ chave: string }>(`select chave from app.${funcao}()`))).rows;
/** Mensagem administrativa: sem tipo de consulta, motivo ou dado de saúde. */
export const textoLembrete = (c: { nome: string; como_chamar: string | null; inicio: Date }, canal: string) =>
  `Olá, ${primeiroNome(c)}! Seu horário é ${diaLongo(c.inicio)}, às ${hora(c.inicio)}. ${canal === "email" ? "Se precisar mudar, fale com o consultório." : "Responda SIM para confirmar ou SAIR para não receber mais avisos."}`;

async function apagarVencidos() {
  if (await apagarTodos([...(await chaves("rotina_audios")), ...(await chaves("rotina_envios"))].map((c) => c.chave))) throw new Error("depósito");
}
/** O que passou 30 dias na Lixeira, menos registro clínico. */
async function esvaziarLixeira() { if (await apagarTodos((await chaves("rotina_lixeira")).map((c) => c.chave))) throw new Error("depósito"); }
async function lembrar() {
  const amanha = somarDias(dataISO(new Date()), 1);
  await rotina(async (tx) => {
    for (const c of (await tx.query<{ consulta_id: string; nome: string; como_chamar: string | null; inicio: Date; canal: string }>("select * from app.rotina_consultas($1::date)", [amanha])).rows)
      await tx.query("select app.rotina_lembrete($1,$2,$3)", [c.consulta_id, c.canal, textoLembrete(c, c.canal)]);
  });
}
/** Depois de tudo o que põe mensagem na fila. */
async function mandarEmails() {
  for (const m of (await rotina((tx) => tx.query<{ id: string; para: string; texto: string; consultorio: string }>("select * from app.rotina_emails()"))).rows) {
    let situacao = "falhou", externo: string | null = null;
    try { externo = await enviarEmail(m.para, `Lembrete de ${m.consultorio}`, m.texto, m.consultorio); situacao = emailLigado() ? "enviada" : "simulada"; } catch { /* fica como falha, visível em Mensagens */ }
    await rotina((tx) => tx.query("select app.rotina_resultado($1,$2,$3)", [m.id, situacao, externo]));
  }
}
/** Sem a conta da Meta, a fila fica parada e nada sai. Devolve quantas mensagens o WhatsApp aceitou. */
export async function enviarWhatsapps(): Promise<{ enviadas: number; falhas: number }> {
  const conta = { enviadas: 0, falhas: 0 };
  if (!whatsappLigado()) return conta;
  const fila = (await rotina((tx) => tx.query<{ id: string; para: string; nome: string; como_chamar: string | null; inicio: Date }>("select * from app.rotina_whatsapps()"))).rows;
  // De cinco em cinco: mesmo com o WhatsApp lento, os vinte cabem no minuto da rotina e nenhum fica reservado sem envio.
  const enviar = async (m: (typeof fila)[number]) => {
    let externo: string | null = null, repetir = false;
    try { externo = await enviarModelo(m.para, [primeiroNome(m), diaLongo(m.inicio), hora(m.inicio)]); conta.enviadas++; } catch (e) { repetir = e instanceof FalhaWhatsapp && e.repetir; conta.falhas++; }
    await rotina((tx) => tx.query("select app.rotina_whatsapp_resultado($1,$2,$3,$4)", [m.id, externo ? "enviada" : "falhou", externo, repetir]));
  };
  for (let i = 0; i < fila.length; i += 5) await Promise.all(fila.slice(i, i + 5).map(enviar));
  return conta;
}
async function whatsapp() { await enviarWhatsapps(); }
/** Espaço do paciente: perguntas que chegaram na hora, consulta de amanhã, água e refeições. */
async function avisar() {
  await rotina((tx) => tx.query("select app.rotina_app()"));
  const base = process.env.APP_URL?.replace(/\/+$/, "");
  try { if (base) await rotina((tx) => tx.query("select app.rotina_acompanhar($1)", [base])); } finally { await despachar(); }
}
async function limpar() { await rotina((tx) => tx.query("select app.rotina_limpeza()")); }
const TAREFAS = [apagarVencidos, limpar, esvaziarLixeira, lembrar, whatsapp, avisar, mandarEmails];
/** Uma volta completa. Repetir não duplica nada, e a falha de uma tarefa não segura as outras. */
export async function darVolta(intervalo = 60): Promise<{ rodou: boolean; falhas: number }> {
  if (!(await rotina((tx) => tx.query<{ ok: boolean }>("select app.rotina_comecar('geral', $1) ok", [intervalo]))).rows[0]!.ok) return { rodou: false, falhas: 0 };
  let falhas = 0;
  for (const t of TAREFAS) try { await t(); } catch (e) { falhas++; console.error("falha na rotina", t.name, (e as { code?: string }).code ?? ""); }
  await rotina((tx) => tx.query("select app.rotina_terminar('geral', $1)", [!falhas]));
  return { rodou: true, falhas };
}
export function chaveCerta(recebida: string | null) {
  const s = process.env.CRON_SECRET, a = Buffer.from(recebida ?? ""), b = Buffer.from(`Bearer ${s}`);
  return !!s && s.length >= 32 && a.length === b.length && timingSafeEqual(a, b);
}
