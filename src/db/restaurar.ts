import type { Consultavel } from "./conexao";
type Linha = Record<string, unknown>;
const lista = (v: unknown) => (Array.isArray(v) ? v.map(String) : []);
const ANTES: Record<string, string[]> = { secretaria: ["agenda", "cadastro", "pre_consulta", "recebimentos"], estagiaria: ["anamnese", "prontuario", "avaliacoes", "exames", "planos", "diario", "biblioteca"] };
/** Cópia feita quando ainda havia secretária e estagiária: vira equipe, com as mesmas chaves que a migração 036 deu. */
function atualizar(tabela: string, l: Linha): Linha {
  if (tabela === "app.tarefa") return ANTES[String(l.destinada_a)] ? { ...l, destinada_a: "equipe" } : l;
  const base = tabela === "app.membro" || tabela === "app.convite" ? ANTES[String(l.funcao)] : undefined;
  if (!base) return l;
  const fechadas = lista(l.restricoes), abertas = lista(l.liberacoes).filter((a) => l.funcao === "estagiaria" || a === "assistente" || a === "lixeira");
  return { ...l, funcao: "equipe", restricoes: [], liberacoes: [...new Set([...base.filter((a) => !fechadas.includes(a)), ...abertas])] };
}
/** Devolve uma cópia a um banco vazio. Roda como dono do banco: as regras de cada linha ficam desligadas só nesta transação. */
export async function restaurar(tx: Consultavel, copia: { versao: number; tabelas: Record<string, unknown[]> }) {
  if (copia.versao !== 1) throw new Error("Versão de cópia desconhecida.");
  const nomes = Object.keys(copia.tabelas);
  if (!nomes.every((n) => /^(app|identidade)\.[a-z_]+$/.test(n))) throw new Error("Cópia com tabela estranha.");
  if ((await tx.query("select 1 from app.consultorio limit 1")).rows.length) throw new Error("O banco já tem consultório. A cópia só volta para um banco vazio.");
  await tx.query("set local session_replication_role = replica");
  // Os alimentos da tabela oficial já vêm com a instalação, com outros números. Valem os da cópia, que os planos citam.
  await tx.query("delete from app.alimento");
  for (const n of nomes) {
    if (!copia.tabelas[n]!.length) continue;
    const c = (await tx.query<{ c: string }>("select string_agg(quote_ident(attname), ',' order by attnum) c from pg_attribute where attrelid = $1::regclass and attnum > 0 and not attisdropped and attgenerated = ''", [n])).rows[0]!.c;
    await tx.query(`insert into ${n} (${c}) overriding system value select ${c} from jsonb_populate_recordset(null::${n}, $1::text::jsonb) on conflict do nothing`, [JSON.stringify(copia.tabelas[n]!.map((l) => atualizar(n, l as Linha)))]);
  }
  for (const s of (await tx.query<{ t: string; a: string; q: string }>("select c.oid::regclass::text t, a.attname a, pg_get_serial_sequence(c.oid::regclass::text, a.attname) q from pg_class c join pg_attribute a on a.attrelid = c.oid where a.attidentity <> '' and c.relnamespace in ('app'::regnamespace, 'identidade'::regnamespace)")).rows)
    await tx.query(`select setval($1, coalesce((select max(${s.a}) from ${s.t}), 0) + 1, false)`, [s.q]);
  return nomes.reduce((t, n) => t + copia.tabelas[n]!.length, 0);
}
