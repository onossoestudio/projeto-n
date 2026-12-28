import dados from "./oms.json";

/** Tabelas da OMS (2006 até 5 anos, 2007 de 5 a 19). Só no servidor: o arquivo é grande. Três números por linha: L, M e S. */
type Sexo = "feminino" | "masculino";
type LMS = readonly [number, number, number];
const T = dados as Record<"wfa" | "lhfa" | "bfa" | "bmi" | "hfa" | "wfa510", Record<Sexo, number[]>>;
export const MES = 30.4375;
const ULTIMO_DIA = 1856, PRIMEIRO_MES = 61, ULTIMO_MES = 228;
export const FONTE_OMS = "OMS, padrões de 2006 e referência de 2007. Pontos de corte do SISVAN";
export type Indice = "peso" | "estatura" | "imc";
export const INDICES: Record<Indice, { nome: string; unidade: string; casas: number }> = {
  peso: { nome: "Peso por idade", unidade: "kg", casas: 1 }, estatura: { nome: "Estatura por idade", unidade: "cm", casas: 0 }, imc: { nome: "IMC por idade", unidade: "kg/m²", casas: 1 },
};
const linha = (t: number[], i: number): LMS | null => (i >= 0 && i * 3 + 2 < t.length ? [t[i * 3]!, t[i * 3 + 1]!, t[i * 3 + 2]!] : null);

/** L, M e S para o dia de vida. Fora da faixa da tabela, nulo. */
export function lms(ind: Indice, sexo: Sexo, dias: number): LMS | null {
  if (dias < 0) return null;
  if (dias <= ULTIMO_DIA) return linha(T[ind === "peso" ? "wfa" : ind === "estatura" ? "lhfa" : "bfa"][sexo], Math.round(dias));
  // O peso por idade da OMS para aos 10 anos. Depois, vale o IMC.
  const t = T[ind === "peso" ? "wfa510" : ind === "estatura" ? "hfa" : "bmi"][sexo], m = Math.max(PRIMEIRO_MES, dias / MES), i = Math.floor(m), f = m - i;
  if (m > (ind === "peso" ? 120 : ULTIMO_MES)) return null;
  const a = linha(t, i - PRIMEIRO_MES)!, b = linha(t, i + 1 - PRIMEIRO_MES) ?? a;
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
}
/** Valor que corresponde a um escore z. */
export const valorEm = ([l, m, s]: LMS, z: number) => (Math.abs(l) < 1e-6 ? m * Math.exp(s * z) : m * (1 + l * s * z) ** (1 / l));
/** Escore z. Além de 3 desvios, peso e IMC usam a distância fixa entre 2 e 3 desvios, como manda a OMS. */
export function escore(ind: Indice, t: LMS, y: number) {
  const [l, m, s] = t, z = Math.abs(l) < 1e-6 ? Math.log(y / m) / s : ((y / m) ** l - 1) / (l * s);
  if (ind === "estatura" || Math.abs(z) <= 3) return z;
  const lado = z > 0 ? 1 : -1, tres = valorEm(t, 3 * lado), dois = valorEm(t, 2 * lado);
  return lado * 3 + (y - tres) / Math.abs(tres - dois);
}
export function percentil(z: number) {
  const t = 1 / (1 + 0.2316419 * Math.abs(z)), d = 0.3989422804 * Math.exp((-z * z) / 2);
  const p = d * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return (z > 0 ? 1 - p : p) * 100;
}
export function classificar(ind: Indice, z: number, dias: number): string {
  if (ind === "peso") return z < -3 ? "Muito baixo peso para a idade" : z < -2 ? "Baixo peso para a idade" : z <= 2 ? "Peso adequado para a idade" : "Peso elevado para a idade";
  if (ind === "estatura") return z < -3 ? "Muito baixa estatura para a idade" : z < -2 ? "Baixa estatura para a idade" : "Estatura adequada para a idade";
  const [a, b, c] = dias <= ULTIMO_DIA ? ["Risco de sobrepeso", "Sobrepeso", "Obesidade"] : ["Sobrepeso", "Obesidade", "Obesidade grave"];
  return z < -3 ? "Magreza acentuada" : z < -2 ? "Magreza" : z <= 1 ? "Eutrofia" : z <= 2 ? a! : z <= 3 ? b! : c!;
}
export const diasDeVida = (nascimento: string, dia: string) => Math.round((Date.parse(`${dia}T12:00:00Z`) - Date.parse(`${nascimento}T12:00:00Z`)) / 864e5);
export type Achado = { ind: Indice; valor: number; z: number; percentil: number; classe: string };
export function avaliar(sexo: Sexo, dias: number, m: { peso?: number; altura?: number }): Achado[] {
  const v: Record<Indice, number | undefined> = { peso: m.peso, estatura: m.altura, imc: m.peso && m.altura ? m.peso / (m.altura / 100) ** 2 : undefined };
  return (Object.keys(INDICES) as Indice[]).flatMap((ind) => {
    const t = lms(ind, sexo, dias), y = v[ind];
    if (!t || !y) return [];
    const z = escore(ind, t, y);
    return [{ ind, valor: y, z, percentil: percentil(z), classe: classificar(ind, z, dias) }];
  });
}
/** Linhas de referência entre duas idades, em meses, prontas para o gráfico. */
export function referencias(ind: Indice, sexo: Sexo, de: number, ate: number) {
  const n = 40, idades = Array.from({ length: n + 1 }, (_, i) => de + ((ate - de) * i) / n);
  return [-3, -2, 0, ...(ind === "imc" ? [1] : []), 2, 3].map((z) => ({ z, pontos: idades.flatMap((m) => { const t = lms(ind, sexo, m * MES); return t ? [{ x: m, y: valorEm(t, z) }] : []; }) }));
}
