import "server-only";
import { dataISO } from "@/comum";
import type { Consultavel } from "@/db/conexao";
import { permite, type Quem } from "@/nucleo/equipe";
import { SQL_A_COBRAR } from "@/nucleo/cobranca";
/** O que espera por esta pessoa, para o sino da barra. Só contagens: nome de paciente não aparece aqui. */
export async function pendenciasDe(tx: Consultavel, quem: Quem): Promise<{ href: string; texto: string }[]> {
  const l: { href: string; texto: string }[] = [], por = (n: number, href: string, um: string, varios: string) => { if (n) l.push({ href, texto: n === 1 ? um : varios.replace("#", String(n)) }); };
  // As contagens numa ida só: esta conta roda em toda troca de tela.
  const nutri = quem.funcao === "nutricionista", c = (await tx.query<Record<"cobrancas" | "pedidos" | "tarefas" | "diario" | "respondidos" | "recados", number>>(`select
    ${!permite(quem, "agenda") ? "0" : "(select count(*)::int from app.pedido_horario where situacao = 'novo' and inicio > now())"} pedidos,
    (select count(*)::int from app.tarefa where concluida_em is null and destinada_a = $2 and prazo <= $1::date) tarefas,
    ${!permite(quem, "recebimentos") ? "0" : `(select count(*)::int from app.lancamento l join app.paciente p on p.id = l.paciente_id where ${SQL_A_COBRAR})`} cobrancas,
    ${nutri ? "(select count(*)::int from app.registro_diario r where categoria <> 'agua' and criado_em > now() - interval '7 days' and reacao is null and not exists (select 1 from app.comentario_diario c where c.registro_id = r.id and c.da_equipe))" : "0"} diario,
    ${nutri ? "(select count(*)::int from app.envio_monitoramento where respondido_em is not null and visto_em is null)" : "0"} respondidos,
    ${nutri ? "(select count(*)::int from app.recado where not da_equipe and lido_em is null)" : "0"} recados`, [dataISO(new Date()), quem.funcao])).rows[0]!;
  por(c.pedidos, "/agenda/pedidos", "1 pedido de horário", "# pedidos de horário");
  por(c.cobrancas, "/gestao/cobrancas", "1 cobrança para enviar", "# cobranças para enviar");
  por(c.tarefas, "/#tarefas", "1 tarefa vencendo", "# tarefas vencendo");
  if (nutri) {
    por(c.recados, "/conversas", "1 mensagem de paciente sem ler", "# mensagens de pacientes sem ler");
    por(c.diario, "/diario?ver=abertos", "1 registro no diário sem resposta", "# registros no diário sem resposta");
    por(c.respondidos, "/monitoramentos", "1 monitoramento respondido", "# monitoramentos respondidos");
    for (const p of (await tx.query<{ paciente_id: string; n: string }>("select paciente_id, count(*) n from app.encaminhamento where resposta is null group by 1 limit 5")).rows) por(Number(p.n), `/pacientes/${p.paciente_id}`, "1 dúvida da estagiária", "# dúvidas da estagiária");
    for (const p of (await tx.query<{ id: string; paciente_id: string }>("select id, paciente_id from app.plano where estado = 'em_revisao' and arquivado_em is null limit 5")).rows) l.push({ href: `/pacientes/${p.paciente_id}/planos/${p.id}`, texto: "Plano para revisar" });
  }
  if (quem.funcao === "estagiaria") for (const p of (await tx.query<{ id: string; paciente_id: string }>("select id, paciente_id from app.plano where estado = 'rascunho' and comentario is not null and arquivado_em is null limit 5")).rows) l.push({ href: `/pacientes/${p.paciente_id}/planos/${p.id}`, texto: "Plano devolvido para correção" });
  return l;
}
