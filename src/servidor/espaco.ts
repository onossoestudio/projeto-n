import "server-only";
import type { Consultavel } from "@/db/conexao";
import type { Pergunta, Respostas } from "@/nucleo/formulario";
import type { Porcao } from "@/nucleo/diario";
import type { Categoria, Frequencia, Reacao } from "@/nucleo/paciente";

/** Leituras do painel sobre o espaço do paciente. A permissão de cada linha é do banco. */
export type NoFeed = { id: string; paciente_id: string; nome: string; categoria: Categoria; refeicao: string | null; comentario: string | null; porcoes: Porcao[]; editado_em: Date | null; arquivo_id: string | null; quando: Date; criado_em: Date; reacao: Reacao | null; comentarios: { id: string; equipe: boolean; texto: string }[] };
export async function feed(tx: Consultavel, f: { paciente?: string | null; categoria?: string | null; abertos?: boolean; antes?: string | null; limite: number }) {
  return (await tx.query<NoFeed>(`select r.id, r.paciente_id, p.nome, r.categoria, r.refeicao, r.comentario, r.porcoes, r.editado_em, r.arquivo_id, r.quando, r.criado_em, r.reacao,
      coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'equipe', c.da_equipe, 'texto', c.texto) order by c.criado_em) from app.comentario_diario c where c.registro_id = r.id), '[]') comentarios
    from app.registro_diario r join app.paciente p on p.id = r.paciente_id
   where r.categoria <> 'agua' and ($1::uuid is null or r.paciente_id = $1) and ($2::text is null or r.categoria = $2) and ($3::timestamptz is null or r.quando < $3)
     and (not $4::boolean or (r.reacao is null and not exists (select 1 from app.comentario_diario c where c.registro_id = r.id and c.da_equipe)))
   order by r.quando desc limit $5`, [f.paciente ?? null, f.categoria ?? null, f.antes ?? null, !!f.abertos, f.limite])).rows;
}
export type Monitor = { id: string; paciente_id: string; nome: string; titulo: string; perguntas: Pergunta[]; frequencia: Frequencia; inicio: string; hora: string; termino: string | null; dias: number[] | null; datas: string[] | null; por_email: boolean; prazo_horas: number; pausado: boolean; enviados: number; respondidos: number };
export const monitores = async (tx: Consultavel, paciente?: string) => (await tx.query<Monitor>(`select m.id, m.paciente_id, p.nome, m.titulo, m.perguntas, m.frequencia, m.inicio::text, left(m.hora::text, 5) hora, m.termino::text, m.dias, m.datas::text[] datas, m.por_email, m.prazo_horas, m.pausado_em is not null pausado,
    (select count(*)::int from app.envio_monitoramento e where e.monitoramento_id = m.id and (e.respondido_em is not null or e.vence_em < now())) enviados,
    (select count(*)::int from app.envio_monitoramento e where e.monitoramento_id = m.id and e.respondido_em is not null) respondidos
  from app.monitoramento m join app.paciente p on p.id = m.paciente_id where m.arquivado_em is null and ($1::uuid is null or m.paciente_id = $1) order by lower(p.nome), m.criado_em`, [paciente ?? null])).rows;
export type Envio = { id: string; monitoramento_id: string; paciente_id: string; nome: string; titulo: string; perguntas: Pergunta[]; respostas: Respostas | null; criado_em: Date; vence_em: Date; respondido_em: Date | null; visto_em: Date | null };
export const envios = async (tx: Consultavel, paciente?: string) => (await tx.query<Envio>(`select e.id, e.monitoramento_id, e.paciente_id, p.nome, e.titulo, e.perguntas, e.respostas, e.criado_em, e.vence_em, e.respondido_em, e.visto_em
  from app.envio_monitoramento e join app.paciente p on p.id = e.paciente_id where ($1::uuid is null or e.paciente_id = $1) order by coalesce(e.respondido_em, e.criado_em) desc limit ${paciente ? 200 : 400}`, [paciente ?? null])).rows;
export const modelosDePergunta = async (tx: Consultavel) => (await tx.query<{ id: string; nome: string; perguntas: Pergunta[] }>("select id, nome, conteudo -> 'perguntas' perguntas from app.modelo where tipo = 'questionario' and arquivado_em is null order by nome")).rows.filter((m) => m.perguntas?.length);
/** Quem usa o aplicativo, com a última mensagem. As conversas mais recentes primeiro. */
export const conversas = async (tx: Consultavel) => (await tx.query<{ paciente_id: string; nome: string; texto: string | null; da_equipe: boolean | null; em: Date | null; novas: number }>(`select p.id paciente_id, p.nome, u.texto, u.da_equipe, u.criado_em em,
    (select count(*)::int from app.recado r where r.paciente_id = p.id and not r.da_equipe and r.lido_em is null) novas
  from app.paciente p left join lateral (select texto, da_equipe, criado_em from app.recado r where r.paciente_id = p.id order by criado_em desc limit 1) u on true
  where p.arquivado_em is null and (u.criado_em is not null or exists (select 1 from app.acesso_app a where a.paciente_id = p.id and a.revogado_em is null and a.aceito_em is not null))
  order by u.criado_em desc nulls last, lower(p.nome) limit 200`)).rows;
export type Situacao = "sem" | "convidado" | "vencido" | "ativo" | "terminou";
export type AcessoApp = { paciente_id: string; email: string; aceito_em: Date | null; convite_expira_em: Date; termina_em: string | null; visto_em: Date | null; situacao: Situacao };
export const SQL_ACESSO = `select a.paciente_id, a.email, a.aceito_em, a.convite_expira_em, a.termina_em::text, a.visto_em,
  case when a.aceito_em is null then case when a.convite_expira_em > now() then 'convidado' else 'vencido' end when a.termina_em < (now() at time zone 'America/Sao_Paulo')::date then 'terminou' else 'ativo' end situacao
  from app.acesso_app a where a.revogado_em is null`;
export const SITUACAO_APP: Record<Situacao, string> = { sem: "Sem acesso", convidado: "Convite enviado", vencido: "Convite vencido", ativo: "Usando", terminou: "Acesso terminado" };
