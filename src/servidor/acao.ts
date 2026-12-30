import "server-only";
import { z } from "zod";
import { dataValida } from "@/comum";
import type { Consultavel } from "@/db/conexao";

export type Estado = { erro?: string; ok?: string; link?: string; texto?: string; /** Pede o motivo antes de seguir. Traz o que a pessoa viu, para a confirmação valer só para isso. */ conferir?: string };

const MENSAGENS: [RegExp, string][] = [
  [/horario_ocupado/, "Já existe consulta nesse horário. Escolha outro."],
  [/horario_bloqueado/, "Esse horário está bloqueado na agenda."],
  [/horario_com_consulta/, "Há consulta marcada nesse período. Remarque antes de bloquear."],
  [/consulta_encerrada/, "Essa consulta já foi encerrada e não muda mais."],
  [/convite_invalido/, "Este convite não vale para a sua conta. Peça um novo à nutricionista."],
  [/termino_invalido/, "Informe uma data de término futura, de até dois anos."],
  [/falta_responsavel/, "Paciente com menos de 16 anos: informe o nome do responsável que aceitou."],
  [/falta_nascimento/, "Informe antes a data de nascimento, em Dados cadastrais."],
  [/consultorio_ja_existe/, "Você já tem um consultório."],
  [/registro_revisado/, "Registro revisado não muda. Abra uma nova versão para editar."],
  [/mudou_antes/, "Outra pessoa mudou isto enquanto você editava. Atualize a página para ver a versão nova."],
  [/uma_gestacao_ativa/, "Já existe um acompanhamento de gestação aberto. Encerre o atual antes."],
  [/passo_invalido/, "O plano já mudou de situação. Atualize a página."],
  [/falta_comentario/, "Escreva o que precisa ser corrigido."],
  [/paciente_na_lixeira/, "Este paciente está na Lixeira. Restaure por lá."],
  [/paciente_com_registro/, "Esta ficha tem registros ligados a ela e não pode ser apagada de vez. Ela fica guardada aqui."],
  [/paciente_arquivado/, "Este paciente está arquivado. Reative a ficha para continuar."],
  [/consulta_futura/, "Este paciente tem consulta marcada. Cancele a consulta antes de arquivar ou excluir."],
  [/plano_sem_aprovacao/, "Aprove o plano antes de liberar."],
  [/sem_consulta/, "O plano só pode ser liberado depois de uma consulta. Encerre a consulta na agenda ou, se atendeu sem agendamento, escreva e revise o registro no Prontuário."],
  [/documento_emitido/, "Documento emitido não muda. Anule e faça outro."],
  [/documento_com_lacuna/, "O documento ainda tem lacuna entre colchetes ou está vazio."],
  [/vaga_ja_oferecida/, "Esse horário já está oferecido a outra pessoa. Espere a resposta ou cancele a oferta."],
  [/vaga_invalida/, "Escolha um horário futuro e um prazo entre 10 minutos e 2 dias."],
  [/oferta_vencida/, "O prazo dessa oferta acabou. Ofereça a vaga de novo."],
  [/oferta_encerrada/, "Essa oferta já foi respondida."],
  [/uma_espera_por_paciente/, "Este paciente já está na lista de espera."],
  [/um_custo_por_mes|uma_cobranca_por_consulta/, "Este lançamento já existe."],
  [/parcelas_invalidas/, "Use de 1 a 24 parcelas, com pelo menos um centavo em cada."],
  [/soma_das_parcelas/, "A soma das parcelas precisa ser igual ao valor combinado."],
  [/servico_invalido/, "Este serviço não pode ser escolhido na agenda. Atualize a página e escolha outro."],
  [/data_futura/, "O pagamento não pode ter data futura."],
  [/vinculo_familiar_responsavel_id_dependente_id_key/, "Esse vínculo já existe."],
  [/horario_indisponivel/, "Esse horário acabou de ser ocupado. Escolha outro."],
  [/falta_termo_teleconsulta/, "Registre antes o termo de teleconsulta, em Dados cadastrais."],
  [/sem_autorizacao_contato|sem_autorizacao_whatsapp/, "O paciente não autorizou este contato, ou falta o telefone ou o e-mail no cadastro."],
  [/muitos_envios/, "Muitos arquivos grandes hoje. Tente de novo amanhã."],
  [/falta_consentimento_gravacao/, "Registre antes o termo de gravação desta modalidade e a data de nascimento."],
  [/um_lembrete_por_consulta/, "Já existe um lembrete para esta consulta."],
  [/pagina_publica_endereco_key/, "Esse endereço já está em uso. Escolha outro."],
  [/falta_uso_de_ia/, "Registre antes o termo de uso de inteligência artificial, em Dados cadastrais."],
  [/chamada_fechada|chamada_cheia/, "A chamada não está aberta agora."],
  [/falta_termo_sigilo/, "Leia e aceite o termo de sigilo para entrar na equipe."],
  [/email_da_equipe/, "Este e-mail é de alguém da equipe. Use o e-mail do paciente."],
  [/acesso_ja_aceito/, "Este paciente já usa o aplicativo. Encerre o acesso atual antes de convidar outro e-mail."],
  [/convite_app_invalido/, "Este convite não vale mais. Peça outro ao consultório."],
  [/data_do_diario/, "Use uma data de até 30 dias atrás."],
  [/muitos_registros/, "Você chegou ao limite de registros de hoje. Continue amanhã."],
  [/registro_antigo/, "Só dá para apagar no primeiro dia. Para corrigir, edite o registro."],
  [/registro_fechado/, "Este registro tem mais de 30 dias e não muda mais. Se precisar, escreva um comentário."],
  [/conversa_fechada/, "A conversa está fechada por aqui. Use o contato do consultório."],
  [/muitos_recados/, "Você já mandou muitas mensagens hoje. Tente de novo amanhã."],
  [/sem_acesso_app/, "O paciente ainda não usa o aplicativo. Envie o convite primeiro."],
  [/foto_antiga/, "A foto só pode ser trocada no primeiro dia. O resto do registro ainda pode mudar."],
  [/envio_encerrado/, "O prazo destas perguntas acabou ou elas já foram respondidas."],
  [/conta_da_equipe/, "Esta conta também trabalha em um consultório. Peça para sair da equipe antes de excluir."],
  [/alimento_consultorio_id_fonte/, "Já existe um alimento com este nome. Escolha outro."],
  [/nao_encontrado/, "Item não encontrado."],
  [/sem_permissao|row-level security|permission denied/, "Sua função não permite fazer isso."],
];
export function traduzir(erro: unknown): Estado {
  if (erro instanceof Aviso) return { erro: erro.message };
  const e = erro as { message?: string; constraint?: string; code?: string };
  const texto = `${e?.message ?? ""} ${e?.constraint ?? ""}`;
  const achada = MENSAGENS.find(([r]) => r.test(texto));
  if (!achada) console.error("falha em ação", e?.code ?? "sem código", process.env.NODE_ENV === "development" ? e?.message : "");
  return { erro: achada?.[1] ?? "Não foi possível salvar. Confira os campos e tente de novo." };
}
/** Erro com texto pronto para a pessoa ler. */
export class Aviso extends Error {}

z.config(z.locales.pt());
const vazio = (v: unknown) => (typeof v === "string" && v.trim() === "" ? null : v);
export const opcional = <T extends z.ZodType>(t: T) => z.preprocess(vazio, t.nullish().transform((v) => v ?? null));
export const id = z.uuid("Item inválido.");
export const data = z.string().refine(dataValida, "Data inválida.");
export const caixa = z.preprocess((v) => v === "on", z.boolean());
/** Aceita vírgula ou ponto. */
export const numero = (min: number, max: number, nome: string) =>
  z.preprocess((v) => (typeof v === "string" ? Number(v.trim().replace(",", ".")) : v),
    z.number(`${nome}: número inválido.`).min(min, `${nome}: mínimo ${min}.`).max(max, `${nome}: máximo ${max}.`));
export const numeroOpcional = (min: number, max: number, nome: string) => opcional(numero(min, max, nome));
export const jsonDe = <T extends z.ZodType>(t: T) =>
  z.preprocess((v) => { try { return typeof v === "string" ? JSON.parse(v) : v; } catch { return undefined; } }, t);

export function ler<T extends z.ZodType>(esquema: T, form: FormData): { valor: z.output<T> } | { erro: string } {
  const r = esquema.safeParse(Object.fromEntries(form));
  return r.success ? { valor: r.data } : { erro: r.error.issues[0]?.message ?? "Confira os campos." };
}
/** Alteração que não encontra a linha é falta de permissão, não sucesso. */
export async function alterar(tx: Consultavel, sql: string, valores: unknown[]) {
  if (!(await tx.query(sql, valores)).rows[0]) throw new Error("sem_permissao");
}
