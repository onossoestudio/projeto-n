import { z } from "zod";

type Sexo = "feminino" | "masculino";
export type Entrada = { peso: number; altura: number; idade: number; sexo: Sexo; massaMagra?: number | null; semanas?: number | null; imcAnterior?: number | null };
export const NIVEIS = { inativo: "Inativo", pouco: "Pouco ativo", ativo: "Ativo", muito: "Muito ativo" } as const;
export type Nivel = keyof typeof NIVEIS;
type Quatro = Record<Nivel, [base: number, idade: number, altura: number, peso: number]>;

/* EER 2023: já inclui a atividade física. Nunca recebe fator de atividade de novo. */
const EER: Record<"adulto" | "jovem", Record<Sexo, Quatro>> = {
  adulto: {
    masculino: { inativo: [753.07, -10.83, 6.5, 14.1], pouco: [581.47, -10.83, 8.3, 14.94], ativo: [1004.82, -10.83, 6.52, 15.91], muito: [-517.88, -10.83, 15.61, 19.11] },
    feminino: { inativo: [584.9, -7.01, 5.72, 11.71], pouco: [575.77, -7.01, 6.6, 12.14], ativo: [710.25, -7.01, 6.54, 12.34], muito: [511.83, -7.01, 9.07, 12.56] },
  },
  jovem: {
    masculino: { inativo: [-447.51, 3.68, 13.01, 13.15], pouco: [19.12, 3.68, 8.62, 20.28], ativo: [-388.19, 3.68, 12.66, 20.46], muito: [-671.75, 3.68, 15.38, 23.25] },
    feminino: { inativo: [55.59, -22.25, 8.43, 17.07], pouco: [-297.54, -22.25, 12.77, 14.73], ativo: [-189.55, -22.25, 11.74, 18.34], muito: [-709.59, -22.25, 18.22, 14.25] },
  },
};
const eer = (grupo: "adulto" | "jovem", e: Entrada, n: Nivel) => { const [b, i, a, p] = EER[grupo][e.sexo][n]; return b + i * e.idade + a * e.altura + p * e.peso; };
/* 2º e 3º trimestres. O termo final muda com o IMC de antes da gestação. */
const EER_GESTANTE: Record<Nivel, [number, number, number]> = { inativo: [1131.2, 0.34, 12.15], pouco: [693.35, 5.73, 10.2], ativo: [-223.84, 13.23, 8.15], muito: [-779.72, 18.45, 8.73] };
const deposito = (imc: number) => (imc < 18.5 ? 300 : imc < 25 ? 200 : imc < 30 ? 150 : -50);
/** Custo do crescimento somado à EER de 3 a 18 anos. */
const crescimento = (idade: number, sexo: Sexo) => (idade < 4 ? (sexo === "masculino" ? 20 : 15) : idade < 9 ? 15 : idade < 14 ? (sexo === "masculino" ? 25 : 30) : 20);

type Formula = { nome: string; referencia: string; tipo: "basal" | "total"; idade: [number, number]; pedeMassaMagra?: boolean; pedeGestacao?: boolean; conta: (e: Entrada, n: Nivel) => number };
export const FORMULAS: Record<string, Formula> = {
  mifflin: { nome: "Mifflin-St Jeor, 1990", referencia: "Mifflin e colaboradores. Am J Clin Nutr, 1990;51:241-7", tipo: "basal", idade: [18, 120],
    conta: (e) => 10 * e.peso + 6.25 * e.altura - 5 * e.idade + (e.sexo === "masculino" ? 5 : -161) },
  harris: { nome: "Harris-Benedict revisada, 1984", referencia: "Roza e Shizgal. Am J Clin Nutr, 1984;40:168-82", tipo: "basal", idade: [18, 120],
    conta: (e) => (e.sexo === "masculino" ? 88.362 + 13.397 * e.peso + 4.799 * e.altura - 5.677 * e.idade : 447.593 + 9.247 * e.peso + 3.098 * e.altura - 4.33 * e.idade) },
  cunningham: { nome: "Cunningham, 1980", referencia: "Cunningham. Am J Clin Nutr, 1980;33:2372-4", tipo: "basal", idade: [18, 120], pedeMassaMagra: true,
    conta: (e) => 500 + 22 * (e.massaMagra ?? NaN) },
  eer_adulto: { nome: "EER adultos, 2023", referencia: "NASEM. Dietary Reference Intakes for Energy, 2023", tipo: "total", idade: [19, 120], conta: (e, n) => eer("adulto", e, n) },
  eer_jovem: { nome: "EER de 3 a 18 anos, 2023", referencia: "NASEM. Dietary Reference Intakes for Energy, 2023", tipo: "total", idade: [3, 18], conta: (e, n) => eer("jovem", e, n) + crescimento(e.idade, e.sexo) },
  eer_gestante: { nome: "EER gestantes, 2023", referencia: "NASEM. Dietary Reference Intakes for Energy, 2023", tipo: "total", idade: [19, 50], pedeGestacao: true,
    conta: (e, n) => { if ((e.semanas ?? 0) < 14) return eer("adulto", e, n); const [a, c, d] = EER_GESTANTE[n]; return a - 2.04 * e.idade + c * e.altura + d * e.peso + 9.16 * e.semanas! + deposito(e.imcAnterior!); } },
};

/** MET de referência por atividade. A pessoa pode digitar outro valor. */
export const ATIVIDADES: Record<string, [string, number]> = {
  caminhada: ["Caminhada em ritmo moderado", 3.5], corrida: ["Corrida a 8 km/h", 8.3], bicicleta: ["Bicicleta, esforço moderado", 7.5], musculacao: ["Musculação, esforço moderado", 3.5],
  musculacao_forte: ["Musculação, esforço vigoroso", 6], natacao: ["Natação, esforço moderado", 5.8], futebol: ["Futebol recreativo", 7], danca: ["Dança", 5], ioga: ["Ioga", 2.5], pilates: ["Pilates", 3], outra: ["Outra atividade", 4],
};
const n = (min: number, max: number) => z.number().min(min).max(max);
export const Entradas = z.object({
  peso: n(2, 400).nullable(), altura: n(40, 240).nullable(), massaMagra: n(1, 250).nullable(),
  idade: n(0, 120).nullable(), sexo: z.enum(["feminino", "masculino"]).nullable(),
  basal: z.enum(["formula", "medido"]), formula: z.string().max(30), basalMedido: n(200, 8000).nullable(),
  total: z.enum(["formula", "medido"]), totalMedido: n(300, 12000).nullable(),
  semanas: n(1, 42).nullable().default(null), imcAnterior: n(12, 80).nullable().default(null),
  nivel: z.enum(["inativo", "pouco", "ativo", "muito"]), fator: n(1, 2.6), injuria: n(0.7, 2.2),
  atividades: z.array(z.object({ id: z.string().max(40), tipo: z.string().max(30), met: n(1, 25), minutos: n(0, 600), vezes: n(0, 21) })).max(15),
  gastoManual: n(0, 6000), adicional: z.object({ tipo: z.enum(["nenhum", "gestacao", "lactacao"]), kcal: n(0, 1200) }),
  ajuste: n(-1500, 1500),
});
export type Entradas = z.infer<typeof Entradas>;
export const ENTRADAS_PADRAO: Entradas = {
  peso: null, altura: null, massaMagra: null, idade: null, sexo: null, basal: "formula", formula: "mifflin", basalMedido: null, total: "formula", totalMedido: null,
  semanas: null, imcAnterior: null, nivel: "pouco", fator: 1.4, injuria: 1, atividades: [], gastoManual: 0, adicional: { tipo: "nenhum", kcal: 0 }, ajuste: 0,
};
export type Resultado = { basal: number | null; total: number | null; meta: number | null; porPeso: number | null; passos: string[]; falta: string[]; avisos: string[]; referencia: string };

const k = (v: number) => `${Math.round(v)} kcal`;
/** Conta completa, com os passos escritos. Nada é arredondado antes do fim. */
export function calcular(e: Entradas): Resultado {
  const f = FORMULAS[e.formula] ?? FORMULAS.mifflin!;
  const passos: string[] = [], falta: string[] = [], avisos: string[] = [];
  const usaFormula = e.basal === "formula" || e.total === "formula";
  if (usaFormula) {
    if (!e.sexo) falta.push("sexo no cadastro");
    if (e.idade === null) falta.push("nascimento no cadastro");
    if (!e.peso) falta.push("peso");
    if (!e.altura) falta.push("altura");
    if (f.pedeMassaMagra && !e.massaMagra) falta.push("massa livre de gordura");
    if (f.pedeGestacao && !e.semanas) falta.push("semanas de gestação");
    if (f.pedeGestacao && (e.semanas ?? 0) >= 14 && !e.imcAnterior) falta.push("IMC antes da gestação");
  }
  if (e.idade !== null && (e.idade < f.idade[0] || e.idade > f.idade[1])) avisos.push(`${f.nome} foi feita para pessoas de ${f.idade[0]} a ${f.idade[1]} anos.`);
  const pronta = !falta.length ? f.conta(e as Entrada, e.nivel) : null;
  let basal: number | null = null, total: number | null = null;
  if (e.basal === "medido") { basal = e.basalMedido; if (basal) passos.push(`Basal medido por calorimetria: ${k(basal)}`); else falta.push("basal medido"); }
  else if (f.tipo === "basal" && pronta !== null) { basal = pronta; passos.push(`Basal por ${f.nome}: ${k(basal)}`); }

  if (e.total === "medido") { total = e.totalMedido; if (total) passos.push(`Total medido: ${k(total)}`); else falta.push("total medido"); }
  else if (f.tipo === "total" && e.basal === "formula") {
    if (pronta !== null) { total = pronta; passos.push(`Total por ${f.nome}, nível ${NIVEIS[e.nivel].toLowerCase()}: ${k(total)}. A atividade já está incluída.`); }
    if (e.atividades.length || e.gastoManual) avisos.push("Esta equação já inclui atividade física. Os exercícios listados não foram somados.");
  } else if (basal !== null) {
    total = basal * e.fator * e.injuria;
    passos.push(`${k(basal)} x ${e.fator} de atividade${e.injuria !== 1 ? ` x ${e.injuria} de condição clínica` : ""} = ${k(total)}`);
    // MET menos 1: o gasto de repouso daquele tempo já está no basal.
    const exercicio = e.peso ? e.atividades.reduce((t, a) => t + ((a.met - 1) * e.peso! * (a.minutos / 60) * a.vezes) / 7, 0) : 0;
    if (exercicio) { total += exercicio; passos.push(`Exercícios, média por dia: + ${k(exercicio)}`); }
    if (exercicio && e.fator > 1.4) avisos.push("O fator de atividade está acima de 1,4 e há exercícios somados. Confira se o treino não está contado duas vezes.");
    if (e.gastoManual) { total += e.gastoManual; passos.push(`Gasto informado: + ${k(e.gastoManual)}`); }
  }
  if (f.pedeGestacao && e.sexo === "masculino") avisos.push("Esta equação é para gestantes.");
  if (f.pedeGestacao && e.adicional.tipo === "gestacao" && e.adicional.kcal) avisos.push("Esta equação já inclui a energia da gestação. O adicional está somado por cima.");
  if (total !== null && e.adicional.tipo !== "nenhum" && e.adicional.kcal) { total += e.adicional.kcal; passos.push(`${e.adicional.tipo === "gestacao" ? "Gestação" : "Lactação"}: + ${k(e.adicional.kcal)}`); }
  const meta = total !== null ? total + e.ajuste : null;
  if (meta !== null && e.ajuste) passos.push(`Ajuste de ${e.ajuste > 0 ? "+" : ""}${e.ajuste} kcal: meta de ${k(meta)}`);
  if (meta !== null && basal !== null && meta < basal) avisos.push("A meta está abaixo do gasto basal.");
  if (meta !== null && meta < 1200 && (e.idade ?? 30) >= 18) avisos.push("A meta está abaixo de 1200 kcal por dia.");
  return { basal, total, meta, porPeso: meta !== null && e.peso ? meta / e.peso : null, passos, falta, avisos, referencia: usaFormula ? f.referencia : "Calorimetria" };
}
