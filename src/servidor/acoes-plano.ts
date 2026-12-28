"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { Conteudo, mudancas, pendencias, type Comida } from "@/nucleo/plano";
import type { Resultado } from "@/nucleo/energia";
import { Aviso, id, ler, traduzir, type Estado } from "./acao";
import { buscar, despensaDe, refsDe } from "./comidas";
import { frase, trava } from "@/nucleo/alergia";
import { conflitosDe } from "./cuidados";
import { dados } from "./contexto";
import { despachar } from "./push";
import { comprasDe, montarPlano } from "./folha-plano";

export async function buscarComida(termo: string, so?: "alimento" | "receita"): Promise<Comida[]> {
  if (typeof termo !== "string" || termo.length > 80) return [];
  return dados((tx) => buscar(tx, termo, so === "alimento" || so === "receita" ? so : undefined));
}
export async function guardarMedida(alimento: string, nome: string, gramas: number): Promise<{ erro?: string }> {
  const r = z.object({ alimento: id, nome: z.string().trim().min(1, "Dê um nome à medida.").max(80), gramas: z.number().min(0.1).max(5000) }).safeParse({ alimento, nome, gramas });
  if (!r.success) return { erro: r.error.issues[0]!.message };
  try {
    await dados((tx, q) => tx.query("insert into app.medida_caseira (consultorio_id, criado_por, alimento_id, nome, gramas) values ($1,$2,$3,$4,$5) on conflict (consultorio_id, alimento_id, nome) do update set gramas = excluded.gramas", [q.consultorioId, q.usuarioId, r.data.alimento, r.data.nome, r.data.gramas]));
    return {};
  } catch (e) { return { erro: traduzir(e).erro }; }
}
const refeicao = (nome: string, hora: string) => ({ id: nome.toLowerCase().normalize("NFD").replace(/[^a-z]/g, "").slice(0, 20), nome, hora, opcoes: [{ id: "a", nome: "", texto: "", itens: [], foto: null, observacao: "" }] });
export async function novoPlano(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ paciente: id, modelo: z.string().max(60).optional(), copiar: z.string().max(60).optional(), calculo: id.optional() }), form);
  if ("erro" in r) return r;
  let novo = "";
  try {
    novo = await dados(async (tx, q) => {
      let conteudo: unknown = null, nome = "Plano alimentar";
      if (r.valor.copiar) { const o = (await tx.query<{ nome: string; conteudo: unknown }>("select nome, conteudo from app.plano where id = $1 and paciente_id = $2", [id.parse(r.valor.copiar), r.valor.paciente])).rows[0]; if (!o) throw new Error("nao_encontrado"); conteudo = o.conteudo; nome = `${o.nome} (cópia)`.slice(0, 120); }
      else if (r.valor.modelo) { const m = (await tx.query<{ nome: string; conteudo: { plano: unknown } }>("select nome, conteudo from app.modelo where id = $1 and tipo = 'plano'", [id.parse(r.valor.modelo)])).rows[0]; if (!m) throw new Error("nao_encontrado"); conteudo = m.conteudo.plano; nome = m.nome; }
      const c = Conteudo.parse(conteudo ?? { refeicoes: [refeicao("Café da manhã", "07:30"), refeicao("Lanche da manhã", "10:00"), refeicao("Almoço", "12:30"), refeicao("Lanche da tarde", "16:00"), refeicao("Jantar", "19:30")] });
      const calc = (await tx.query<{ resultado: Resultado; peso: string | null }>("select resultado, entradas ->> 'peso' peso from app.calculo_energetico where paciente_id = $1 and ($2::uuid is null or id = $2) and arquivado_em is null order by (estado = 'aprovado') desc, data desc, criado_em desc limit 1", [r.valor.paciente, r.valor.calculo ?? null])).rows[0];
      const meta = { kcal: calc?.resultado.meta ? Math.round(calc.resultado.meta) : null, ptn: null, cho: null, lip: null, peso: calc?.peso ? Number(calc.peso) : null };
      return (await tx.query<{ id: string }>("insert into app.plano (consultorio_id, criado_por, paciente_id, nome, conteudo, meta) values ($1,$2,$3,$4,$5,$6) returning id", [q.consultorioId, q.usuarioId, r.valor.paciente, nome, JSON.stringify(c), JSON.stringify(meta)])).rows[0]!.id;
    });
  } catch (e) { return traduzir(e); }
  revalidatePath("/", "layout");
  redirect(`/pacientes/${r.valor.paciente}/planos/${novo}`);
}
export async function moverPlano(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ id, passo: z.enum(["enviado", "devolvido", "aprovado", "liberado"]), comentario: z.string().max(4000).optional() }), form);
  if ("erro" in r) return r;
  const { passo, comentario } = r.valor;
  try {
    await dados(async (tx) => {
      if (passo === "devolvido") return void (await tx.query("select app.mover_plano($1, $2, $3)", [r.valor.id, passo, comentario ?? ""]));
      const p = (await tx.query<{ conteudo: unknown; visto: string; paciente_id: string; dias: number[] }>("select conteudo, dias, atualizado_em::text visto, paciente_id from app.plano where id = $1", [r.valor.id])).rows[0];
      if (!p) throw new Error("nao_encontrado");
      const c = Conteudo.parse(p.conteudo), d = await despensaDe(tx, refsDe(c)), falta = pendencias(c, d);
      if (falta.length) throw new Aviso(`Antes de seguir: ${falta.slice(0, 4).join(" ")}`);
      if (passo !== "enviado") {
        const { abertos } = await conflitosDe(tx, r.valor.id), presos = abertos.filter(trava);
        if (presos.length) throw new Aviso(`Este plano tem conflito com alergia: ${presos.slice(0, 3).map((x) => `${x.alimento} (${frase(x).toLowerCase()})`).join("; ")}${presos.length > 3 ? ` e mais ${presos.length - 3}` : ""}. Troque o alimento ou confirme com o motivo.`);
      }
      if (passo !== "liberado") return void (await tx.query("select app.mover_plano($1, $2)", [r.valor.id, passo]));
      const antes = (await tx.query<{ conteudo: { fonte?: unknown } }>("select conteudo from app.entrega where origem_id = $1 and tipo = 'plano' order by criado_em desc limit 1", [r.valor.id])).rows[0];
      const folha = await montarPlano(tx, r.valor.id);
      await tx.query("select app.liberar_plano($1, $2::timestamptz, $3, $4)", [r.valor.id, p.visto, JSON.stringify({ folha, fonte: c, dias: p.dias, compras: await comprasDe(tx, c, p.dias.length) }), mudancas(antes ? Conteudo.parse(antes.conteudo.fonte) : null, c)]);
    });
  } catch (e) { return traduzir(e); }
  if (passo === "liberado") after(() => despachar().catch(() => console.error("falha nos avisos")));
  revalidatePath("/", "layout");
  return { ok: { enviado: "Plano enviado para revisão.", devolvido: "Plano devolvido com o comentário.", aprovado: "Plano aprovado. Falta liberar.", liberado: "Plano liberado. Quem usa o aplicativo já vê, e o acompanhamento está nas tarefas." }[passo] };
}
export async function guardarModelo(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ plano: id, nome: z.string().trim().min(2, "Dê um nome ao modelo.").max(120), perfil: z.string().trim().max(80), instrucoes: z.string().trim().max(4000) }), form);
  if ("erro" in r) return r;
  try {
    await dados(async (tx, q) => {
      const p = (await tx.query<{ conteudo: unknown }>("select conteudo from app.plano where id = $1", [r.valor.plano])).rows[0];
      if (!p) throw new Error("nao_encontrado");
      const c = Conteudo.parse(p.conteudo); // fotos são do paciente e não entram no modelo
      for (const x of c.refeicoes) for (const o of x.opcoes) o.foto = null;
      await tx.query("insert into app.modelo (consultorio_id, criado_por, tipo, nome, perfil, instrucoes, conteudo) values ($1,$2,'plano',$3,$4,$5,$6)", [q.consultorioId, q.usuarioId, r.valor.nome, r.valor.perfil || null, r.valor.instrucoes || null, JSON.stringify({ plano: c })]);
    });
  } catch (e) { return traduzir(e); }
  return { ok: "Modelo guardado na biblioteca." };
}
