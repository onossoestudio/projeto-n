"use server";
import { revalidatePath } from "next/cache";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { comoPaciente } from "@/db/conexao";
import { Respostas, type Perguntas } from "@/nucleo/formulario";
import { AVISOS, conferirRespostas } from "@/nucleo/paciente";
import { pedeAtencao } from "@/nucleo/questionarios";
import { Aviso, id, ler, traduzir, type Estado } from "./acao";
import { deposito } from "./arquivos";
import { banco } from "./banco";
import { sessao } from "./contexto";
import { login } from "./login";
import type { DadosAbertura } from "@/nucleo/abertura";
import { doPaciente, identidade, inicio, perfis } from "./paciente";
import { codigoValido, novoCodigo, dentroDoLimite, publico, resumo } from "./publico";
import { hostAceito } from "./push";

async function guardarPerfil(v: string) { (await cookies()).set("perfil", v, { httpOnly: true, sameSite: "lax", secure: !!process.env.APP_URL?.startsWith("https://"), path: "/", maxAge: 31536000 }); }
async function fazer(ok: string, tarefa: Parameters<typeof doPaciente<unknown>>[0]): Promise<Estado> {
  try { await doPaciente(tarefa); } catch (e) { return traduzir(e); }
  revalidatePath("/app", "layout");
  return { ok };
}

export type ConviteApp = { consultorio: string; profissional: string; registro: string; email: string };
export async function abrirConviteApp(codigo: string): Promise<ConviteApp | null> {
  if (!codigoValido(codigo) || !(await dentroDoLimite("convite-app", 60))) return null;
  return publico(async (tx) => (await tx.query<{ c: ConviteApp | null }>("select app.publico_convite_app($1) c", [resumo(codigo)])).rows[0]!.c);
}
export async function aceitarConviteApp(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ id, politica: z.literal("on", "Marque que leu e concorda com a política de privacidade.") }), form), u = await sessao();
  if ("erro" in r) return r;
  if (!u) redirect("/app/entrar");
  try {
    await guardarPerfil(await comoPaciente(await banco(), { usuarioId: u.id }, async (tx) => (await tx.query<{ id: string }>("select app.pac_aceitar($1) id", [r.valor.id])).rows[0]!.id));
  } catch (e) { return traduzir(e); }
  revalidatePath("/app", "layout");
  redirect("/app/instalar?primeira=1");
}
export async function trocarPerfil(_: Estado, form: FormData): Promise<Estado> {
  const alvo = String(form.get("id")), p = (await perfis()).find((x) => x.id === alvo);
  if (!p) return { erro: "Este acesso não está mais disponível." };
  await guardarPerfil(p.id); revalidatePath("/app", "layout"); redirect("/app");
}
export async function beberAgua(ml: number): Promise<Estado> {
  const v = z.number().int().min(50, "Anote de 50 a 3000 ml.").max(3000, "Anote de 50 a 3000 ml.").safeParse(ml);
  if (!v.success) return { erro: v.error.issues[0]!.message };
  return fazer("Água anotada.", (tx) => tx.query("select app.pac_registrar('agua', null, null, $1, now(), null)", [v.data]));
}
export async function desfazerAgua(): Promise<Estado> { return fazer("Último copo desfeito.", (tx) => tx.query("select app.pac_desfazer_agua()")); }
export async function apagarRegistro(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ id }), form);
  if ("erro" in r) return r;
  try {
    const chave = await doPaciente(async (tx) => (await tx.query<{ c: string | null }>("select app.pac_apagar_registro($1) c", [r.valor.id])).rows[0]!.c);
    if (chave) await deposito().apagar(chave);
  } catch (e) { return traduzir(e); }
  revalidatePath("/app", "layout");
  return { ok: "Registro apagado." };
}
export async function comentarNoDiario(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ id, texto: z.string().trim().min(1, "Escreva o comentário.").max(1000) }), form);
  if ("erro" in r) return r;
  return fazer("Comentário enviado.", (tx) => tx.query("select app.pac_comentar($1, $2)", [r.valor.id, r.valor.texto]));
}
/** As perguntas vêm do banco: o que o aparelho manda é só a resposta. */
export async function responderEnvio(envio: string, dadas: unknown): Promise<Estado & { atencao?: boolean }> {
  const i = id.safeParse(envio), r = Respostas.safeParse(dadas);
  if (!i.success || !r.success) return { erro: "Confira as respostas." };
  try {
    const atencao = await doPaciente(async (tx) => {
      const e = (await tx.query<{ perguntas: z.infer<typeof Perguntas> }>("select perguntas from app.pac_envios() where id = $1 and respondido_em is null", [i.data])).rows[0];
      if (!e) throw new Error("envio_encerrado");
      const c = conferirRespostas(e.perguntas, r.data);
      if ("falta" in c) throw new Aviso(c.falta ? `Falta responder: ${c.falta}` : "Responda pelo menos uma pergunta.");
      await tx.query("select app.pac_responder($1, $2)", [i.data, JSON.stringify(c.respostas)]);
      return pedeAtencao(c.respostas);
    });
    revalidatePath("/app", "layout");
    return { ok: "Respostas enviadas.", atencao };
  } catch (e) { return traduzir(e); }
}
/** Pré-consulta respondida por dentro. Vale o mesmo envio do link: respondido aqui, o link deixa de valer. */
export async function responderPrevia(envio: string, dadas: unknown): Promise<Estado & { atencao?: boolean }> {
  const i = id.safeParse(envio), r = Respostas.safeParse(dadas);
  if (!i.success || !r.success) return { erro: "Confira as respostas." };
  try {
    const atencao = await doPaciente(async (tx) => {
      const e = (await tx.query<{ perguntas: z.infer<typeof Perguntas> }>("select perguntas from app.pac_previas() where id = $1", [i.data])).rows[0];
      if (!e) throw new Error("envio_encerrado");
      const c = conferirRespostas(e.perguntas, r.data);
      if ("falta" in c) throw new Aviso(c.falta ? `Falta responder: ${c.falta}` : "Responda pelo menos uma pergunta.");
      await tx.query("select app.pac_responder_previa($1, $2)", [i.data, JSON.stringify(c.respostas)]);
      return pedeAtencao(c.respostas);
    });
    revalidatePath("/app", "layout");
    return { ok: "Respostas enviadas.", atencao };
  } catch (e) { return traduzir(e); }
}
export async function mandarRecado(texto: string): Promise<Estado> {
  const r = z.string().trim().min(1, "Escreva a mensagem.").max(2000, "Use até 2000 letras.").safeParse(texto);
  return r.success ? fazer("Mensagem enviada.", (tx) => tx.query("select app.pac_mandar_recado($1)", [r.data])) : { erro: r.error.issues[0]!.message };
}
export async function lerRecados(): Promise<void> { await doPaciente((tx) => tx.query("select app.pac_ler_recados()")).catch(() => undefined); }
/** O código só existe na resposta: o banco guarda o resumo dele, como no link enviado pela nutricionista. */
export async function abrirChamada(consulta: string): Promise<{ codigo?: string; erro?: string }> {
  if (!id.safeParse(consulta).success) return { erro: "Consulta não encontrada." };
  const codigo = novoCodigo();
  try { await doPaciente((tx) => tx.query("select app.pac_abrir_chamada($1, $2)", [consulta, resumo(codigo)])); return { codigo }; } catch (e) {
    const m = e instanceof Error ? e.message : "";
    if (/falta_termo/.test(m)) return { erro: "Falta o seu termo de teleconsulta. Peça ao consultório para registrar." };
    if (/chamada_fechada/.test(m)) return { erro: "A chamada abre 30 minutos antes do horário marcado." };
    return { erro: traduzir(e).erro };
  }
}
/** Marca e nome para a abertura do espaço. Vazio para quem ainda não tem acesso aberto: segue direto. */
export async function aberturaDoPaciente(): Promise<DadosAbertura | null> {
  if (!(await perfis()).length) return null;
  const [i, m] = await Promise.all([inicio(), identidade()]);
  return { funcao: "paciente", consultorio: i.consultorio, logo: m.logo, fonte: m.fonte };
}
export async function lerAvisos(): Promise<void> { await doPaciente((tx) => tx.query("select app.pac_ler_avisos()")).catch(() => undefined); }
export async function salvarPreferencias(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ tratamento: z.string().trim().max(60, "Use até 60 letras.") }), form);
  if ("erro" in r) return r;
  const avisos = Object.fromEntries(Object.keys(AVISOS).map((k) => [k, form.get(`aviso_${k}`) === "on"]));
  return fazer("Preferências salvas.", (tx) => tx.query("select app.pac_preferencias($1, $2)", [r.valor.tratamento, JSON.stringify(avisos)]));
}
export async function escolherEstagiaria(_: Estado, form: FormData): Promise<Estado> {
  const recusa = form.get("recusa") === "sim";
  return fazer(recusa ? "Sua escolha ficou registrada na ficha." : "A estagiária voltou a participar.", (tx) => tx.query("select app.pac_estagiaria($1)", [recusa]));
}
const Inscricao = z.object({ endpoint: z.string().max(1000).refine(hostAceito), keys: z.object({ p256dh: z.string().regex(/^[\w-]{87}$/), auth: z.string().regex(/^[\w-]{22}$/) }) });
export async function ligarAvisos(inscricao: unknown): Promise<Estado> {
  const r = Inscricao.safeParse(inscricao);
  if (!r.success) return { erro: "Este navegador não é aceito para avisos." };
  return fazer("Avisos ligados neste aparelho.", (tx) => tx.query("select app.pac_inscrever($1, $2, $3)", [r.data.endpoint, r.data.keys.p256dh, r.data.keys.auth]));
}
export async function desligarAvisos(endereco: string): Promise<Estado> { return fazer("Avisos desligados neste aparelho.", (tx) => tx.query("select app.pac_desinscrever($1)", [String(endereco).slice(0, 1000)])); }
export async function sairDoConsultorio(): Promise<Estado> {
  try { await doPaciente((tx) => tx.query("select app.pac_sair_do_consultorio()")); } catch (e) { return traduzir(e); }
  (await cookies()).delete("perfil"); revalidatePath("/app", "layout"); redirect("/app/acesso");
}
/** Pede a senha de novo: um celular destravado na mesa não pode apagar a conta de ninguém. */
export async function excluirConta(_: Estado, form: FormData): Promise<Estado> {
  const u = await sessao(), senha = String(form.get("senha") ?? "");
  if (!u) redirect("/app/entrar");
  if (!senha || senha.length > 128) return { erro: "Digite sua senha." };
  if (!(await dentroDoLimite("excluir-conta", 8))) return { erro: "Muitas tentativas. Tente de novo em uma hora." };
  const certa = await (await login()).api.verifyPassword({ body: { password: senha }, headers: await headers() }).then((r) => r.status, () => false);
  if (!certa) return { erro: "Senha incorreta." };
  try { await comoPaciente(await banco(), { usuarioId: u.id }, (tx) => tx.query("select app.pac_excluir_conta()")); } catch (e) { return traduzir(e); }
  (await cookies()).delete("perfil");
  redirect("/app/entrar?excluida=1");
}
