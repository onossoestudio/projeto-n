"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { Consultavel } from "@/db/conexao";
import { LIXEIRA, naLixeiraDe } from "@/nucleo/lixeira";
import { alterar, id, ler, traduzir, type Estado } from "./acao";
import { deposito } from "./arquivos";
import { dados } from "./contexto";
const Alvo = z.object({ id, tabela: z.enum(Object.keys(LIXEIRA) as [string]) });
/** Fora da Lixeira, o banco esconde nota e arquivo excluídos. Cada pessoa só mexe nas tabelas que a função dela devolve. */
const naLixeira = <T>(tabela: string, tarefa: (tx: Consultavel) => Promise<T>, soNutri = false) => dados(async (tx, q) => {
  if (!naLixeiraDe(q).includes(tabela) || (soNutri && q.funcao !== "nutricionista")) throw new Error("sem_permissao");
  await tx.query("select set_config('app.lixeira', 'sim', true)");
  return tarefa(tx);
});
export async function restaurar(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(Alvo, form);
  if ("erro" in r) return r;
  try { await naLixeira(r.valor.tabela, (tx) => alterar(tx, `update app.${r.valor.tabela} set ${LIXEIRA[r.valor.tabela]!.volta ?? "arquivado_em = null"} where id = $1 and ${LIXEIRA[r.valor.tabela]!.quando ?? "arquivado_em"} is not null returning id`, [r.valor.id])); } catch (e) { return traduzir(e); }
  revalidatePath("/", "layout");
  return { ok: "Restaurado. Já voltou para o lugar de antes." };
}
export async function apagarDeVez(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(Alvo, form);
  if ("erro" in r) return r;
  const { tabela, id: alvo } = r.valor;
  if (tabela === "paciente") {
    try { await naLixeira(tabela, (tx) => tx.query("select app.apagar_paciente($1)", [alvo]), true); } catch (e) { return traduzir(e); }
    revalidatePath("/", "layout");
    return { ok: "Apagado de vez." };
  }
  if (!LIXEIRA[tabela]!.apaga) return { erro: "Registro clínico não pode ser apagado de vez. Ele fica guardado aqui." };
  try {
    const l = await naLixeira(tabela, async (tx) => (await tx.query<{ chave?: string }>(`delete from app.${tabela} where id = $1 and arquivado_em is not null returning ${tabela === "arquivo" ? "chave" : "id"}`, [alvo])).rows[0], true);
    if (!l) throw new Error("nao_encontrado");
    if (l.chave) await deposito().apagar(l.chave);
  } catch (e) { return traduzir(e); }
  revalidatePath("/", "layout");
  return { ok: "Apagado de vez." };
}
