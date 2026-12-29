"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { Consultavel } from "@/db/conexao";
import { TIPO_MODELO, type TipoModelo } from "@/nucleo/biblioteca";
import { ANAMNESES } from "@/nucleo/modelos-iniciais";
import { QUESTIONARIOS } from "@/nucleo/questionarios";
import { AVISO_PLANO, CARDAPIOS, FAIXAS, GRUPOS, PRONTOS, RECEITAS, itensDoGrupo, montarPlano, montarRefeicao, type Base } from "@/nucleo/prontos";
import { ler, traduzir, type Estado } from "./acao";
import { dados } from "./contexto";

async function baseTaco(tx: Consultavel): Promise<Base> {
  const l = (await tx.query<{ id: string; nome: string; n: Base[string]["n"]; medidas: Base[string]["medidas"] }>("select id, nome, nutrientes n, medidas from app.alimento where consultorio_id is null and fonte = 'TACO'")).rows;
  return Object.fromEntries(l.map((a) => [a.nome, a]));
}
/** Copia o conteúdo pronto para a biblioteca do consultório. O que já existe com o mesmo nome fica como está. */
export async function trazerProntos(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ o: z.enum(["tudo", "receita", "grupo", ...Object.keys(TIPO_MODELO)] as string[]) }), form);
  if ("erro" in r) return r;
  const quer = (x: string) => r.valor.o === "tudo" || r.valor.o === x;
  try {
    const n = await dados(async (tx, q) => {
      if (q.funcao !== "nutricionista") throw new Error("sem_permissao");
      let n = 0;
      const b = ["tudo", "receita", "grupo", "plano", "refeicao"].includes(r.valor.o) ? await baseTaco(tx) : {};
      const modelo = async (tipo: TipoModelo, nome: string, perfil: string | null, instrucoes: string | null, conteudo: unknown) => { n += (await tx.query("insert into app.modelo (consultorio_id, criado_por, tipo, nome, perfil, instrucoes, conteudo) select $1,$2,$3,$4,$5,$6,$7 where not exists (select 1 from app.modelo where tipo = $3 and nome = $4 and arquivado_em is null) returning id", [q.consultorioId, q.usuarioId, tipo, nome, perfil, instrucoes, JSON.stringify(conteudo)])).rows.length; };
      if (quer("anamnese")) for (const a of ANAMNESES) await modelo("anamnese", a.nome, a.perfil, null, { perguntas: a.perguntas });
      if (quer("questionario")) for (const a of QUESTIONARIOS) await modelo("questionario", a.nome, a.perfil, null, { perguntas: a.perguntas });
      for (const m of PRONTOS) if (quer(m.tipo)) await modelo(m.tipo, m.nome, m.perfil ?? null, m.instrucoes ?? null, m.conteudo);
      if (quer("plano")) for (const c of CARDAPIOS) for (const k of FAIXAS) await modelo("plano", `${c.nome}, ${k} kcal`, c.perfil, AVISO_PLANO, { plano: montarPlano(c, k, b) });
      if (quer("refeicao")) for (const c of CARDAPIOS) for (const x of c.refeicoes) await modelo("refeicao", x[2], c.perfil, null, { refeicao: montarRefeicao(x, b) });
      if (quer("receita")) for (const x of RECEITAS) n += (await tx.query("insert into app.receita (consultorio_id, criado_por, nome, rendimento, porcao, preparo, tags, ingredientes) select $1,$2,$3,$4,$5,$6,$7,$8 where not exists (select 1 from app.receita where nome = $3 and arquivado_em is null) returning id",
        [q.consultorioId, q.usuarioId, x.nome, x.rendimento, x.porcao, x.preparo, x.tags, JSON.stringify(x.ingredientes.flatMap(([i, gramas]) => (b[i] ? [{ id: b[i].id, gramas, medida: "" }] : [])))])).rows.length;
      if (quer("grupo")) for (const g of GRUPOS) n += (await tx.query("insert into app.grupo_equivalente (consultorio_id, criado_por, nome, itens) select $1,$2,$3,$4 where not exists (select 1 from app.grupo_equivalente where nome = $3 and arquivado_em is null) returning id", [q.consultorioId, q.usuarioId, g.nome, JSON.stringify(itensDoGrupo(g, b))])).rows.length;
      return n;
    });
    revalidatePath("/", "layout");
    return { ok: n ? `${n === 1 ? "1 item adicionado" : `${n} itens adicionados`}.` : "Você já tem todos." };
  } catch (e) { return traduzir(e); }
}
