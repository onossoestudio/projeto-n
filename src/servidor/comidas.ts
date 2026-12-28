import "server-only";
import type { Consultavel } from "@/db/conexao";
import { nutrientesDaReceita, type Comida, type Conteudo, type Despensa } from "@/nucleo/plano";
import type { Valores } from "@/nucleo/nutrientes";

type LA = { id: string; nome: string; grupo: string | null; fonte: string; nutrientes: Valores; medidas: { nome: string; gramas: number }[] };
type LR = { id: string; nome: string; rendimento: string; porcao: string | null; ingredientes: { id: string; gramas: number }[] };
const SQL_A = `select a.id, a.nome, a.grupo, a.fonte, a.nutrientes,
  a.medidas || coalesce((select jsonb_agg(jsonb_build_object('nome', m.nome, 'gramas', m.gramas) order by m.nome) from app.medida_caseira m where m.alimento_id = a.id), '[]'::jsonb) medidas from app.alimento a`;
const comoAlimento = (l: LA): Comida => ({ id: l.id, tipo: "alimento", nome: l.nome, grupo: l.grupo, fonte: l.fonte, n: l.nutrientes, medidas: l.medidas });

async function comoReceitas(tx: Consultavel, rs: LR[]): Promise<{ comidas: Comida[]; base: Despensa }> {
  const ids = [...new Set(rs.flatMap((r) => r.ingredientes.map((i) => i.id)))];
  const base: Despensa = ids.length ? Object.fromEntries((await tx.query<LA>(`${SQL_A} where a.id = any($1::uuid[])`, [ids])).rows.map((l) => [l.id, comoAlimento(l)])) : {};
  return { base, comidas: rs.map((r) => {
    const { n, peso } = nutrientesDaReceita(r.ingredientes, base), porcao = Math.round(peso / Number(r.rendimento)) || 0;
    return { id: r.id, tipo: "receita", nome: r.nome, grupo: "Receitas", fonte: "Receita do consultório", n, porcao, dentro: r.ingredientes.flatMap((i) => base[i.id]?.nome ?? []), medidas: porcao ? [{ nome: r.porcao || "porção", gramas: porcao }] : [] };
  }) };
}
export async function despensaDe(tx: Consultavel, refs: { tipo: string; id: string }[]): Promise<Despensa> {
  const a = [...new Set(refs.filter((r) => r.tipo === "alimento").map((r) => r.id))], r = [...new Set(refs.filter((x) => x.tipo === "receita").map((x) => x.id))];
  const la = a.length ? (await tx.query<LA>(`${SQL_A} where a.id = any($1::uuid[])`, [a])).rows.map(comoAlimento) : [];
  const lr = r.length ? (await comoReceitas(tx, (await tx.query<LR>("select id, nome, rendimento, porcao, ingredientes from app.receita where id = any($1::uuid[])", [r])).rows)).comidas : [];
  return Object.fromEntries([...la, ...lr].map((c) => [c.id, c]));
}
export const refsDe = (c: Conteudo) => c.refeicoes.flatMap((r) => r.opcoes.flatMap((o) => o.itens.flatMap((i) => [i, ...i.subs])));

export async function buscar(tx: Consultavel, termo: string, so?: "alimento" | "receita"): Promise<Comida[]> {
  // Cada palavra precisa aparecer, em qualquer ordem, com ou sem acento.
  const ps = termo.split(/\s+/).map((p) => p.replace(/[%_\\]/g, "")).filter((p) => p.length > 1).slice(0, 6);
  if (!ps.length) return [];
  const filtro = ps.map((_, i) => `app.sem_acento(nome) like '%' || app.sem_acento($${i + 1}) || '%'`).join(" and ");
  const ordem = `order by (app.sem_acento(nome) like app.sem_acento($1) || '%') desc, length(nome) limit 25`;
  const la = so === "receita" ? [] : (await tx.query<LA>(`${SQL_A} where a.id in (select id from app.alimento where arquivado_em is null and ${filtro}) ${ordem}`, ps)).rows.map(comoAlimento);
  const lr = so === "alimento" ? [] : (await comoReceitas(tx, (await tx.query<LR>(`select id, nome, rendimento, porcao, ingredientes from app.receita where arquivado_em is null and ${filtro} ${ordem}`, ps)).rows)).comidas;
  return [...lr, ...la].slice(0, 30);
}
export async function ingredientesDe(tx: Consultavel, ids: string[]) {
  const rs = ids.length ? (await tx.query<LR>("select id, nome, rendimento, porcao, ingredientes from app.receita where id = any($1::uuid[])", [ids])).rows : [];
  return { receitas: Object.fromEntries(rs.map((r) => [r.id, r.ingredientes])), base: (await comoReceitas(tx, rs)).base };
}
