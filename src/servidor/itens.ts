"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { TABELAS, type NomeTabela } from "./tabelas";
import { Aviso, traduzir } from "./acao";
import { dados } from "./contexto";

export type Salvo = { erro?: string; conflito?: boolean; visto?: string; id?: string; calculado?: unknown };
const Tabela = z.enum(Object.keys(TABELAS) as [NomeTabela, ...NomeTabela[]]);

async function preparar(tabela: NomeTabela, bruto: unknown, tx: Parameters<Parameters<typeof dados>[0]>[0], paciente: string | null) {
  const t = TABELAS[tabela];
  const r = t.campos.safeParse(bruto);
  if (!r.success) throw new Aviso(r.error.issues[0]?.message ?? "Confira os campos.");
  const campos = r.data as Record<string, unknown>;
  return t.antes ? { ...campos, ...(await t.antes(campos, tx, paciente)) } : campos;
}
/** Texto e números vão como estão; objetos e listas viram JSON, menos listas nativas do banco. */
const valor = (tabela: NomeTabela, k: string, v: unknown) =>
  v !== null && typeof v === "object" && !(TABELAS[tabela].listas ?? []).includes(k) ? JSON.stringify(v) : v;

export async function criarItem(tabela: string, paciente: string | null, bruto: unknown): Promise<Salvo> {
  const t = Tabela.safeParse(tabela);
  if (!t.success || (paciente !== null && !z.uuid().safeParse(paciente).success)) return { erro: "Item inválido." };
  const def = TABELAS[t.data];
  if (def.dePaciente !== (paciente !== null)) return { erro: "Item inválido." };
  try {
    const id = await dados(async (tx, quem) => {
      const campos = await preparar(t.data, bruto, tx, paciente);
      const ks = Object.keys(campos);
      const fixos = paciente ? ["consultorio_id", "criado_por", "paciente_id"] : ["consultorio_id", "criado_por"];
      const vs = [quem.consultorioId, quem.usuarioId, ...(paciente ? [paciente] : []), ...ks.map((k) => valor(t.data, k, campos[k]))];
      return (await tx.query<{ id: string }>(
        `insert into app.${t.data} (${[...fixos, ...ks].join(", ")}) values (${vs.map((_, i) => `$${i + 1}`).join(", ")}) returning id`, vs)).rows[0]!.id;
    });
    revalidatePath("/", "layout");
    return { id };
  } catch (e) { return { erro: traduzir(e).erro }; }
}

/** Salvamento automático. "visto" é a versão que a pessoa tinha na tela: se mudou, não sobrescreve. */
export async function salvarItem(tabela: string, id: string, bruto: unknown, visto: string): Promise<Salvo> {
  const t = Tabela.safeParse(tabela);
  if (!t.success || !z.uuid().safeParse(id).success || typeof visto !== "string" || visto.length > 60) return { erro: "Item inválido." };
  try {
    return await dados(async (tx) => {
      const pac = TABELAS[t.data].dePaciente
        ? ((await tx.query<{ p: string }>(`select paciente_id p from app.${t.data} where id = $1`, [id])).rows[0]?.p ?? null) : null;
      const campos = await preparar(t.data, bruto, tx, pac);
      const ks = Object.keys(campos);
      const { rows } = await tx.query<{ v: string }>(
        `update app.${t.data} set ${ks.map((k, i) => `${k} = $${i + 3}`).join(", ")} where id = $1 and atualizado_em = $2::timestamptz returning atualizado_em::text v`,
        [id, visto, ...ks.map((k) => valor(t.data, k, campos[k]))]);
      if (rows[0]) return { visto: rows[0].v, calculado: TABELAS[t.data].devolver ? campos[TABELAS[t.data].devolver!] : undefined };
      const agora = (await tx.query<{ v: string }>(`select atualizado_em::text v from app.${t.data} where id = $1`, [id])).rows[0];
      return agora && agora.v !== visto
        ? { conflito: true, erro: "Outra pessoa mudou isto enquanto você editava. Copie o que escreveu e atualize a página." }
        : { erro: "Sua função não permite mudar este item." };
    });
  } catch (e) { return { erro: traduzir(e).erro }; }
}

export async function arquivarItem(tabela: string, id: string, arquivar: boolean): Promise<Salvo> {
  const t = Tabela.safeParse(tabela);
  if (!t.success || !z.uuid().safeParse(id).success || !TABELAS[t.data].arquiva) return { erro: "Item inválido." };
  try {
    const ok = await dados(async (tx) => (await tx.query(`update app.${t.data} set arquivado_em = case when $2::boolean then now() end where id = $1 returning id`, [id, arquivar === true])).rows.length);
    if (!ok) return { erro: "Sua função não permite arquivar este item." };
    revalidatePath("/", "layout");
    return {};
  } catch (e) { return { erro: traduzir(e).erro }; }
}
/** Estados simples: revisar, aprovar ou voltar a rascunho. O banco confere quem pode. */
export async function mudarEstado(tabela: string, id: string, estado: string): Promise<Salvo> {
  const t = Tabela.safeParse(tabela);
  if (!t.success || !z.uuid().safeParse(id).success || !(TABELAS[t.data].estados ?? []).includes(estado)) return { erro: "Item inválido." };
  try {
    const ok = await dados(async (tx) => (await tx.query(`update app.${t.data} set estado = $2 where id = $1 returning id`, [id, estado])).rows.length);
    if (!ok) return { erro: "Sua função não permite fazer isso." };
    revalidatePath("/", "layout");
    return {};
  } catch (e) { return { erro: traduzir(e).erro }; }
}
