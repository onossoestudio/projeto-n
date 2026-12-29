"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { MOTORES, NOMES_MOTOR } from "@/nucleo/motores";
import { guardarSegredo } from "@/nucleo/segredo";
import type { Consultavel } from "@/db/conexao";
import { alterar, Aviso, ler, traduzir, type Estado } from "./acao";
import { acesso, dados } from "./contexto";
import { chaveDoApp, chaveVale, lugarDaChave, pedir } from "./ia";
const motor = z.enum(NOMES_MOTOR);
const soNutri = async () => { const q = await acesso(); if (q.funcao !== "nutricionista") throw new Error("sem_permissao"); return q; };
/** Um de cada vez: desliga antes de ligar, porque o banco aceita só uma IA em uso. */
const ligar = async (tx: Consultavel, m: string) => { await tx.query("update app.motor_ia set em_uso = false where em_uso and motor <> $1", [m]); await alterar(tx, "update app.motor_ia set em_uso = true where motor = $1 returning id", [m]); };
const pronto = (ok: string): Estado => { revalidatePath("/", "layout"); return { ok }; };

export async function salvarChaveIA(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ motor, chave: z.string().trim().min(20, "A chave parece incompleta. Copie de novo.").max(400, "A chave parece longa demais. Copie de novo.").regex(/^[\x21-\x7e]+$/, "A chave não pode ter espaço nem acento. Copie de novo.") }), form);
  if ("erro" in r) return r;
  const { motor: m, chave } = r.valor;
  try {
    const q = await soNutri();
    if (m === "GPT" && chave.startsWith(MOTORES.Claude.inicio)) throw new Aviso("Esta chave é do Claude. Feche e use o botão do Claude.");
    if (!chave.startsWith(MOTORES[m].inicio)) throw new Aviso(`Esta chave não parece ser do ${m}. Ela começa com ${MOTORES[m].inicio}`);
    const vale = await chaveVale(m, chave);
    if (vale !== "sim") throw new Aviso(vale === "nao" ? `Chave recusada (${MOTORES[m].empresa}). Confira se copiou inteira.` : `Sem resposta de lá agora (${MOTORES[m].empresa}). Tente em um minuto.`);
    await dados(async (tx) => {
      const cifrada = guardarSegredo(process.env.BETTER_AUTH_SECRET ?? "", lugarDaChave(q.consultorioId, m), chave);
      await tx.query("insert into app.motor_ia (consultorio_id, motor, cifrada, final, criado_por) values ($1,$2,$3,$4,$5) on conflict (consultorio_id, motor) do update set cifrada = $3, final = $4", [q.consultorioId, m, cifrada, chave.slice(-4), q.usuarioId]);
      await ligar(tx, m);
    });
  } catch (e) { return traduzir(e); }
  return pronto(`Chave aceita. O app agora usa o ${m}.`);
}
export async function usarMotorIA(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ motor }), form);
  if ("erro" in r) return r;
  const m = r.valor.motor;
  try {
    const q = await soNutri();
    await dados(async (tx) => {
      const minha = (await tx.query<{ final: string | null }>("select final from app.motor_ia where motor = $1", [m])).rows[0];
      if (!minha?.final && !chaveDoApp(m)) throw new Aviso(`Coloque antes a chave do ${m}.`);
      if (!minha) await tx.query("insert into app.motor_ia (consultorio_id, motor, criado_por) values ($1,$2,$3)", [q.consultorioId, m, q.usuarioId]);
      await ligar(tx, m);
    });
  } catch (e) { return traduzir(e); }
  return pronto(`O app agora usa o ${m}.`);
}
export async function removerChaveIA(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ motor }), form);
  if ("erro" in r) return r;
  try { await soNutri(); await dados((tx) => alterar(tx, "delete from app.motor_ia where motor = $1 returning id", [r.valor.motor])); } catch (e) { return traduzir(e); }
  return pronto(`Chave do ${r.valor.motor} removida do app.`);
}
/** Uma pergunta de verdade, sem dado de ninguém. Mostra se a chave tem crédito e se o modelo responde. */
export async function testarIA(_: Estado): Promise<Estado> {
  try {
    await soNutri();
    const antes = Date.now(), { simulado } = await pedir({ funcao: "teste", paciente: null, esforco: "low", max: 2000, sistema: "Este é um teste de conexão.", falas: [{ role: "user", content: "Responda apenas: funcionando." }], esquema: z.object({ resposta: z.string() }), simulado: () => ({ resposta: "" }) });
    return simulado ? { erro: "Nenhuma IA ligada. Coloque uma chave." } : pronto(`Funcionando. Respondeu em ${Math.max(1, Math.round((Date.now() - antes) / 1000))} s.`);
  } catch (e) { return traduzir(e); }
}
