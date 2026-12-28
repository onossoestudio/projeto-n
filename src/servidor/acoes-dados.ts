"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { dataISO, somarDias } from "@/comum";
import type { Consultavel } from "@/db/conexao";
import { ANAMNESES } from "@/nucleo/modelos-iniciais";
import { traduzir, type Estado } from "./acao";
import { buscar } from "./comidas";
import { dados } from "./contexto";

type Q = { consultorioId: string; usuarioId: string };
const PESSOAS = [
  { nome: "Ana Demonstração", sexo: "feminino", nascimento: "1991-04-12", altura: 164, serie: [[120, 72.8, 88, 34.1], [60, 70.9, 85, 32.6], [10, 69.4, 82.5, 31.2]], respostas: { motivo: "Quer voltar a ter energia e parar de beliscar à noite.", tentativas: "Já fez dieta restritiva duas vezes e desistiu.", sono: 6, agua: 1200, intestino: 4, alergias: "Nenhuma conhecida." },
    relatado: "Conseguiu manter o café da manhã. Ainda pula o lanche da tarde nos dias de reunião.", conduta: "Deixar lanche pronto na bolsa. Rever em 30 dias." },
  { nome: "Bruno Demonstração", sexo: "masculino", nascimento: "1984-09-30", altura: 178, serie: [[90, 91.5, 102, 28.4], [30, 89.8, 99.5, 27.1]], respostas: { motivo: "Exame com colesterol alto.", tentativas: "Nunca fez acompanhamento.", sono: 7, agua: 1800, intestino: 7, alergias: "Camarão." },
    relatado: "Trocou o refrigerante por água com gás na maioria dos dias.", conduta: "Aumentar fibras no almoço. Repetir exame em três meses." },
];
async function umaFicha(tx: Consultavel, q: Q, p: (typeof PESSOAS)[number]) {
  const base = [q.consultorioId, q.usuarioId], hoje = dataISO(new Date());
  const id = (await tx.query<{ id: string }>("insert into app.paciente (consultorio_id, criado_por, nome, sexo, nascimento, demonstracao) values ($1,$2,$3,$4,$5,true) returning id", [...base, p.nome, p.sexo, p.nascimento])).rows[0]!.id;
  const geral = ANAMNESES[0]!;
  await tx.query("insert into app.formulario (consultorio_id, criado_por, paciente_id, data, tipo, titulo, perguntas, respostas) values ($1,$2,$3,$4,'anamnese',$5,$6,$7)", [...base, id, somarDias(hoje, -p.serie[0]![0]!), geral.nome, JSON.stringify(geral.perguntas), JSON.stringify(p.respostas)]);
  for (const [dias, peso, cintura, gord] of p.serie as [number, number, number, number][])
    await tx.query("insert into app.avaliacao (consultorio_id, criado_por, paciente_id, data, medidas, metodo, gordura) values ($1,$2,$3,$4,$5,'bioimpedancia',$6)", [...base, id, somarDias(hoje, -dias), JSON.stringify({ peso, altura: p.altura, c_cintura: cintura, bio_gordura: gord }), gord]);
  for (const [i, [dias]] of (p.serie as [number, number, number, number][]).entries())
    await tx.query("select app.consulta_demonstracao($1, ($2 || ' ' || $3)::timestamp at time zone 'America/Sao_Paulo', $4)", [id, somarDias(hoje, -dias), p.sexo === "feminino" ? "09:00" : "10:00", i ? "retorno" : "primeira"]);
  await tx.query("insert into app.registro_clinico (consultorio_id, criado_por, paciente_id, data, titulo, relatado, conduta) values ($1,$2,$3,$4,'Retorno',$5,$6)", [...base, id, somarDias(hoje, -p.serie.at(-1)![0]!), p.relatado, p.conduta]);
  const ex = (nome: string, valor: number, unidade: string, minimo: number | null, maximo: number | null, grupo: string) => ({ id: crypto.randomUUID().slice(0, 8), nome, valor, unidade, minimo, maximo, grupo, texto: "", origem: null });
  await tx.query("insert into app.coleta (consultorio_id, criado_por, paciente_id, data, laboratorio, resultados) values ($1,$2,$3,$4,'Laboratório fictício',$5)", [...base, id, somarDias(hoje, -45),
    JSON.stringify([ex("Glicose em jejum", 92, "mg/dL", 70, 99, "Glicose"), ex("Colesterol total", p.sexo === "masculino" ? 236 : 178, "mg/dL", null, 190, "Lipídios"), ex("Ferritina", p.sexo === "feminino" ? 17 : 140, "ng/mL", 20, 300, "Ferro")])]);
  const item = async (busca: string, gramas: number, medida: string) => { const a = (await buscar(tx, busca, "alimento"))[0]; return a ? [{ chave: crypto.randomUUID().slice(0, 8), tipo: "alimento", id: a.id, gramas, medida, subs: [] }] : []; };
  const ref = async (nome: string, hora: string, l: [string, number, string][]) => { const itens = []; for (const [b, g, m] of l) itens.push(...(await item(b, g, m))); return { id: crypto.randomUUID().slice(0, 8), nome, hora, opcoes: [{ id: crypto.randomUUID().slice(0, 8), nome: "", texto: "", itens, foto: null, observacao: "" }] }; };
  const refeicoes = [await ref("Café da manhã", "07:30", [["pão integral", 50, "2 fatias"], ["ovo galinha inteiro cozido", 100, "2 unidades"], ["mamão", 150, "1 fatia"]]), await ref("Almoço", "12:30", [["arroz integral cozido", 120, "4 colheres de sopa"], ["feijão carioca cozido", 90, "1 concha"], ["frango peito sem pele grelhado", 120, "1 filé"]]), await ref("Lanche", "16:00", [["iogurte natural", 170, "1 pote"], ["banana prata", 80, "1 unidade"]])];
  await tx.query("insert into app.plano (consultorio_id, criado_por, paciente_id, nome, dias, conteudo, meta) values ($1,$2,$3,'Plano de exemplo','{0,1,2,3,4,5,6}',$4,$5)", [...base, id, JSON.stringify({ refeicoes, agua: 2000, observacoes: "" }), JSON.stringify({ kcal: 1700, ptn: null, cho: null, lip: null, peso: null })]);
}
export async function criarDemonstracao(_: Estado): Promise<Estado> {
  try {
    await dados(async (tx, q) => {
      if (q.funcao !== "nutricionista") throw new Error("sem_permissao");
      if ((await tx.query("select 1 from app.paciente where demonstracao and arquivado_em is null limit 1")).rows[0]) return;
      for (const p of PESSOAS) await umaFicha(tx, q, p);
    });
  } catch (e) { return traduzir(e); }
  revalidatePath("/", "layout");
  redirect("/pacientes");
}
export async function arquivarDemonstracao(_: Estado): Promise<Estado> {
  try { await dados(async (tx, q) => { if (q.funcao !== "nutricionista") throw new Error("sem_permissao"); await tx.query("update app.consulta set situacao = 'cancelada' where inicio > now() and situacao in ('agendada', 'confirmada') and paciente_id in (select id from app.paciente where demonstracao)"); await tx.query("update app.paciente set arquivado_em = now() where demonstracao and arquivado_em is null"); }); } catch (e) { return traduzir(e); }
  revalidatePath("/", "layout");
  return { ok: "Fichas fictícias arquivadas." };
}
