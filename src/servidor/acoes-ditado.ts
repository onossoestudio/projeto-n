"use server";
import { z } from "zod";
import { buscas, pesoDaMedida, preferirComum, preferirPronto } from "@/nucleo/ditado";
import type { Comida } from "@/nucleo/plano";
import { traduzir } from "./acao";
import { buscar } from "./comidas";
import { dados } from "./contexto";
import { pedir } from "./ia";

/** Um alimento dito, com o que a tabela tem de parecido. O primeiro candidato já vem escolhido. */
export type Dito = { chave: string; dito: string; gramas: number; medida: string; candidatos: Comida[] };
export type Previa = { refeicoes: { nome: string; hora: string; opcoes: { nome: string; observacao: string; itens: Dito[] }[] }[]; agua: number | null; observacoes: string; simulado: boolean };
const Item = z.object({ alimento: z.string(), gramas: z.number().nullable(), quantidade: z.number().nullable(), medida: z.string() });
const Saida = z.object({ refeicoes: z.array(z.object({ nome: z.string(), hora: z.string(), opcoes: z.array(z.object({ nome: z.string(), itens: z.array(Item), observacao: z.string() })) })), agua_ml: z.number().nullable(), observacoes: z.string() });
const EXEMPLO: z.infer<typeof Saida> = { agua_ml: 2000, observacoes: "", refeicoes: [
  { nome: "Café da manhã", hora: "07:30", opcoes: [{ nome: "", observacao: "", itens: [{ alimento: "pão integral", gramas: 50, quantidade: 2, medida: "fatias" }, { alimento: "mamão", gramas: 150, quantidade: 1, medida: "fatia" }] }] },
  { nome: "Almoço", hora: "12:30", opcoes: [{ nome: "", observacao: "", itens: [{ alimento: "arroz integral cozido", gramas: 120, quantidade: 4, medida: "colheres de sopa" }, { alimento: "feijão carioca cozido", gramas: 90, quantidade: 1, medida: "concha" }] }] }] };

/** Transforma o que foi dito em refeições. Devolve uma prévia: nada entra no plano sem a conferência de quem ditou. */
export async function organizarDitado(plano: string, texto: string): Promise<{ erro?: string; previa?: Previa }> {
  const r = z.object({ plano: z.uuid(), texto: z.string().trim().min(10, "Dite ou escreva pelo menos uma refeição.").max(12000, "Texto longo demais. Dite em partes.") }).safeParse({ plano, texto });
  if (!r.success) return { erro: r.error.issues[0]!.message };
  try {
    const p = await dados(async (tx) => (await tx.query<{ paciente_id: string }>("select paciente_id from app.plano where id = $1 and arquivado_em is null", [r.data.plano])).rows[0]);
    if (!p) throw new Error("nao_encontrado");
    const { valor: v, simulado } = await pedir({ funcao: "plano_por_voz", paciente: p.paciente_id, max: 16000, esforco: "low",
      sistema: `A nutricionista ditou refeições de um plano alimentar. Organize o que ela disse, sem acrescentar nada.
alimento: nome curto como numa tabela de alimentos, começando pelo alimento principal e com o preparo quando dito. Exemplos: "frango peito grelhado", "arroz integral cozido", "ovo cozido".
gramas: peso total do item em gramas ou mililitros, só quando ela disse o peso. Se disse apenas a medida caseira, deixe nulo. Nunca estime.
quantidade e medida: a medida caseira dita, por exemplo 4 e "colheres de sopa". Sem medida, nulo e texto vazio.
hora: no formato 07:30, só quando dita. Se ela corrigir o que disse, vale a última versão.
"Ou" entre refeições inteiras vira outra opção da mesma refeição. "Ou" entre dois alimentos vai para observacao.
agua_ml e observacoes: só o que ela disse sobre o dia todo.`,
      falas: [{ role: "user", content: `<ditado>\n${r.data.texto}\n</ditado>` }], esquema: Saida, simulado: () => EXEMPLO });
    const refeicoes = await dados(async (tx) => {
      const vistos = new Map<string, Comida[]>(), l: Previa["refeicoes"] = [];
      const casar = async (nome: string) => {
        for (const b of buscas(nome)) { const c = vistos.get(b) ?? (await buscar(tx, b)); vistos.set(b, c); if (c.length) return preferirPronto(nome, preferirComum(nome, c)).slice(0, 8); }
        return [];
      };
      for (const x of v.refeicoes.slice(0, 12)) {
        const opcoes = [];
        for (const o of x.opcoes.slice(0, 10)) {
          const itens: Dito[] = [];
          for (const i of o.itens.slice(0, 40)) {
            const dito = i.alimento.trim().slice(0, 120); if (!dito) continue;
            const candidatos = await casar(dito), medida = [i.quantidade, i.medida.trim()].filter(Boolean).join(" ").replace(".", ",").slice(0, 80);
            itens.push({ chave: crypto.randomUUID().slice(0, 12), dito, medida, candidatos, gramas: i.gramas && i.gramas > 0 ? Math.min(5000, i.gramas) : candidatos[0] ? pesoDaMedida(candidatos[0], i.quantidade ?? 0, i.medida) : 0 });
          }
          opcoes.push({ nome: o.nome.trim().slice(0, 80), observacao: o.observacao.trim().slice(0, 2000), itens });
        }
        if (opcoes.length) l.push({ nome: x.nome.trim().slice(0, 80) || "Refeição", hora: /^([01]\d|2[0-3]):[0-5]\d$/.test(x.hora) ? x.hora : "", opcoes });
      }
      return l;
    });
    if (!refeicoes.length) return { erro: "Nenhuma refeição foi reconhecida. Diga o nome da refeição e os alimentos." };
    return { previa: { refeicoes, agua: v.agua_ml && v.agua_ml > 0 ? Math.min(10000, v.agua_ml) : null, observacoes: v.observacoes.trim().slice(0, 6000), simulado } };
  } catch (e) { return { erro: traduzir(e).erro }; }
}
