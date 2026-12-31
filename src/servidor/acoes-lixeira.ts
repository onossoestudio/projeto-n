"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { Consultavel } from "@/db/conexao";
import { LIXEIRA, naLixeiraDe } from "@/nucleo/lixeira";
import { alterar, id, jsonDe, ler, traduzir, type Estado } from "./acao";
import { deposito } from "./arquivos";
import { dados } from "./contexto";
const Alvo = z.object({ id, tabela: z.enum(Object.keys(LIXEIRA) as [string]) });
/** Fora da Lixeira, o banco esconde nota e arquivo excluídos. Cada pessoa só mexe nas tabelas que a função dela devolve. */
const naLixeira = <T>(tabela: string, tarefa: (tx: Consultavel) => Promise<T>) => dados(async (tx, q) => {
  if (!naLixeiraDe(q).includes(tabela)) throw new Error("sem_permissao");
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
const Lista = z.object({ itens: jsonDe(z.array(Alvo).min(1, "Selecione pelo menos um item.").max(500)) });
/** Exclui de vez o que a nutricionista confirmou na tela. O banco confere a função, o consultório e se o item está mesmo na Lixeira. */
export async function apagarDeVez(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(Lista, form);
  if ("erro" in r) return r;
  let v: { apagados: number; ficaram: number; chaves: string[] };
  try { v = await dados(async (tx) => (await tx.query<typeof v>("select * from app.esvaziar_lixeira($1::jsonb)", [JSON.stringify(r.valor.itens)])).rows[0]!); } catch (e) { return traduzir(e); }
  // O registro já saiu. Falha no depósito não volta atrás nem vira erro para quem pediu.
  for (let i = 0; i < v.chaves.length; i += 10) for (const f of await Promise.allSettled(v.chaves.slice(i, i + 10).map((c) => deposito().apagar(c)))) if (f.status === "rejected") console.error("arquivo da lixeira ficou no depósito");
  revalidatePath("/", "layout");
  const ficou = v.ficaram === 1 ? "1 item ficou, porque ainda está em uso." : v.ficaram ? `${v.ficaram} itens ficaram, porque ainda estão em uso.` : "";
  if (!v.apagados) return { erro: ficou || "Nada foi excluído. Atualize a página." };
  return { ok: `${v.apagados === 1 ? "1 item excluído" : `${v.apagados} itens excluídos`} de vez. ${ficou}`.trim() };
}
