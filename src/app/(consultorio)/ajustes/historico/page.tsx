import { notFound } from "next/navigation";
import { diaCurto, hora } from "@/comum";
import { acesso, dados } from "@/servidor/contexto";
export const metadata = { title: "Histórico" };
const ALVO: Record<string, string> = { cuidado: "alergias e cuidados", conferencia_alergia: "a conferência de uma alergia", revisao_plano: "a revisão de um plano", entrega: "uma entrega ao paciente", encaminhamento: "uma dúvida encaminhada", medida_caseira: "uma medida caseira", mensagem: "uma mensagem", pedido_horario: "um pedido de horário",
  programa_uso: "o uso de um programa", retorno_adiado: "um retorno adiado", versao_registro: "uma versão do prontuário", uso_ia: "um uso de IA", consultorio: "os dados do consultório", membro: "o acesso da equipe", convite: "um convite", paciente: "uma ficha", termo_aceite: "um termo", consulta: "uma consulta", bloqueio_agenda: "um bloqueio de agenda", tarefa: "uma tarefa", modelo: "um modelo", formulario: "uma anamnese ou questionário",
  registro_clinico: "o prontuário", avaliacao: "uma avaliação", calculo_energetico: "um cálculo", gestacao: "um acompanhamento de gestação", coleta: "exames", arquivo: "um arquivo", nota: "uma nota privada", plano: "um plano", receita: "uma receita", alimento: "um alimento", grupo_equivalente: "um grupo de equivalentes", conduta: "uma prescrição ou meta", documento: "um documento",
  programa: "um programa", programa_paciente: "o programa de um paciente", lancamento: "um lançamento", custo_fixo: "um custo fixo", lista_espera: "a lista de espera", oferta_vaga: "uma vaga", vinculo_familiar: "um vínculo familiar", interessado: "um primeiro contato", link_publico: "um link para paciente", pagina_publica: "a página pública", agenda_externa: "a agenda externa", gravacao: "uma gravação", conversa: "uma conversa com o assistente", chave_leitura: "uma chave de leitura", exportacao: "todos os dados" };
export default async function P() {
  if ((await acesso()).funcao !== "nutricionista") notFound();
  const l = await dados(async (tx) => (await tx.query<{ id: string; pessoa: string | null; acao: string; alvo: string; paciente: string | null; quando: Date }>(`select a.id::text, e.nome pessoa, a.acao, a.alvo, p.nome paciente, a.quando from app.auditoria a
    left join app.nomes_do_historico() e on e.usuario_id = a.usuario_id left join app.paciente p on a.alvo = 'paciente' and p.id::text = a.alvo_id order by a.id desc limit 200`)).rows);
  return <section className="bloco"><h2>Histórico de acessos e mudanças</h2><p className="suave">Últimos 200 registros. Ninguém consegue editar ou apagar. Edições seguidas no mesmo item aparecem uma vez.</p>
    <ul className="lista">{l.map((r) => <li key={r.id} className="linha"><div>{r.pessoa ?? (r.acao === "criou" || r.acao === "alterou" ? "O paciente ou o sistema" : "O sistema")} {r.acao} {r.paciente ? `a ficha de ${r.paciente}` : ALVO[r.alvo] ?? r.alvo}</div><span className="suave numero">{diaCurto(r.quando)}, {hora(r.quando)}</span></li>)}</ul></section>;
}
