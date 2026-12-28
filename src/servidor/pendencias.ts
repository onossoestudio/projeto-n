import "server-only";
import { dataISO, type Funcao } from "@/comum";
import type { Consultavel } from "@/db/conexao";
const quantos = async (tx: Consultavel, sql: string, v: unknown[] = []) => Number((await tx.query<{ n: string }>(`select count(*) n from ${sql}`, v)).rows[0]!.n);
/** O que espera por esta pessoa, para o sino da barra. Só contagens: nome de paciente não aparece aqui. */
export async function pendenciasDe(tx: Consultavel, quem: { funcao: Funcao }): Promise<{ href: string; texto: string }[]> {
  const l: { href: string; texto: string }[] = [], por = (n: number, href: string, um: string, varios: string) => { if (n) l.push({ href, texto: n === 1 ? um : varios.replace("#", String(n)) }); };
  if (quem.funcao !== "estagiaria") por(await quantos(tx, "app.pedido_horario where situacao = 'novo' and inicio > now()"), "/agenda/pedidos", "1 pedido de horário", "# pedidos de horário");
  por(await quantos(tx, "app.tarefa where concluida_em is null and destinada_a = $1 and prazo <= $2::date", [quem.funcao, dataISO(new Date())]), "/#tarefas", "1 tarefa vencendo", "# tarefas vencendo");
  if (quem.funcao === "nutricionista") {
    por(await quantos(tx, "app.registro_diario r where categoria <> 'agua' and criado_em > now() - interval '7 days' and reacao is null and not exists (select 1 from app.comentario_diario c where c.registro_id = r.id and c.da_equipe)"), "/diario?ver=abertos", "1 registro no diário sem resposta", "# registros no diário sem resposta");
    por(await quantos(tx, "app.envio_monitoramento where respondido_em is not null and visto_em is null"), "/monitoramentos", "1 monitoramento respondido", "# monitoramentos respondidos");
    for (const p of (await tx.query<{ paciente_id: string; n: string }>("select paciente_id, count(*) n from app.encaminhamento where resposta is null group by 1 limit 5")).rows) por(Number(p.n), `/pacientes/${p.paciente_id}`, "1 dúvida da estagiária", "# dúvidas da estagiária");
    for (const p of (await tx.query<{ id: string; paciente_id: string }>("select id, paciente_id from app.plano where estado = 'em_revisao' and arquivado_em is null limit 5")).rows) l.push({ href: `/pacientes/${p.paciente_id}/planos/${p.id}`, texto: "Plano para revisar" });
  }
  if (quem.funcao === "estagiaria") for (const p of (await tx.query<{ id: string; paciente_id: string }>("select id, paciente_id from app.plano where estado = 'rascunho' and comentario is not null and arquivado_em is null limit 5")).rows) l.push({ href: `/pacientes/${p.paciente_id}/planos/${p.id}`, texto: "Plano devolvido para correção" });
  return l;
}
