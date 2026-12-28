import { z } from "zod";

/** Campos da avaliação. Cada grupo é livre: preenche só o que foi medido. */
export const GRUPOS = {
  basico: { nome: "Dados básicos", campos: { peso: ["Peso", "kg", 0.5, 400], altura: ["Altura", "cm", 30, 240], peso_usual: ["Peso usual", "kg", 0.5, 400] } },
  bioimpedancia: { nome: "Bioimpedância", campos: {
    bio_gordura: ["Gordura corporal", "%", 1, 75], bio_massa_magra: ["Massa livre de gordura", "kg", 1, 200], bio_muscular: ["Massa muscular esquelética", "kg", 1, 120],
    bio_agua: ["Água corporal", "%", 10, 90], bio_visceral: ["Gordura visceral, nível do aparelho", "", 0, 60], bio_angulo: ["Ângulo de fase", "°", 1, 15] } },
  dobras: { nome: "Dobras cutâneas", campos: {
    d_triceps: ["Tríceps", "mm", 1, 100], d_biceps: ["Bíceps", "mm", 1, 100], d_subescapular: ["Subescapular", "mm", 1, 100], d_suprailiaca: ["Suprailíaca", "mm", 1, 100],
    d_abdominal: ["Abdominal", "mm", 1, 100], d_coxa: ["Coxa", "mm", 1, 100], d_peitoral: ["Peitoral", "mm", 1, 100], d_axilar: ["Axilar média", "mm", 1, 100], d_panturrilha: ["Panturrilha", "mm", 1, 100] } },
  circunferencias: { nome: "Circunferências", campos: {
    c_cintura: ["Cintura", "cm", 20, 250], c_quadril: ["Quadril", "cm", 20, 250], c_abdomen: ["Abdômen", "cm", 20, 250], c_braco: ["Braço relaxado", "cm", 5, 90],
    c_braco_contraido: ["Braço contraído", "cm", 5, 90], c_antebraco: ["Antebraço", "cm", 5, 70], c_pescoco: ["Pescoço", "cm", 10, 90], c_torax: ["Tórax", "cm", 20, 250],
    c_coxa: ["Coxa", "cm", 10, 130], c_panturrilha: ["Panturrilha", "cm", 5, 90], c_cefalica: ["Cefálica", "cm", 20, 70] } },
  outros: { nome: "Ultrassom e densitometria", campos: {
    us_gordura: ["Gordura por ultrassom", "%", 1, 75], dxa_gordura: ["Gordura por densitometria", "%", 1, 75], dxa_massa_magra: ["Massa magra por densitometria", "kg", 1, 200] } },
  diametros: { nome: "Diâmetros ósseos", campos: { o_punho: ["Punho", "cm", 2, 12], o_femur: ["Fêmur", "cm", 4, 20], o_umero: ["Úmero", "cm", 2, 15] } },
  forca: { nome: "Força", campos: { f_direita: ["Preensão, mão direita", "kgf", 0, 120], f_esquerda: ["Preensão, mão esquerda", "kgf", 0, 120], f_sentar: ["Sentar e levantar em 30 s", "repetições", 0, 80] } },
} as const satisfies Record<string, { nome: string; campos: Record<string, readonly [string, string, number, number]> }>;

export const CAMPOS: Record<string, readonly [string, string, number, number]> = Object.assign({}, ...Object.values(GRUPOS).map((g) => g.campos));
export const Medidas = z.record(z.string(), z.number()).superRefine((m, c) => {
  for (const [k, v] of Object.entries(m)) {
    const d = CAMPOS[k];
    if (!d) c.addIssue({ code: "custom", message: "Medida desconhecida." });
    else if (v < d[2] || v > d[3]) c.addIssue({ code: "custom", message: `${d[0]}: use um valor entre ${d[2]} e ${d[3]}.` });
  }
});
export type Medidas = z.infer<typeof Medidas>;
export const METODOS = { nenhum: "Sem composição", bioimpedancia: "Bioimpedância", dobras: "Dobras cutâneas", ultrassom: "Ultrassom", densitometria: "Densitometria", foto: "Estimativa por foto" } as const;
export type Metodo = keyof typeof METODOS;

export type Pessoa = { sexo: "feminino" | "masculino" | null; idade: number | null };

/** IMC sem arredondar. A classificação usa este valor, e só a tela arredonda. */
export const imc = (m: Medidas) => (m.peso && m.altura ? m.peso / (m.altura / 100) ** 2 : null);
const FAIXAS_IMC: [number, string][] = [[16, "Magreza grau 3"], [17, "Magreza grau 2"], [18.5, "Magreza grau 1"], [25, "Peso adequado"], [30, "Sobrepeso"], [35, "Obesidade grau 1"], [40, "Obesidade grau 2"], [Infinity, "Obesidade grau 3"]];
const FAIXAS_IDOSO: [number, string][] = [[22, "Baixo peso"], [27.0000001, "Peso adequado"], [Infinity, "Sobrepeso"]];
export function classificarIMC(v: number, idade: number | null) {
  if (idade !== null && idade < 20) return null; // crianças e adolescentes usam curva por idade
  const idoso = idade !== null && idade >= 60;
  return { nome: (idoso ? FAIXAS_IDOSO : FAIXAS_IMC).find(([ate]) => v < ate)![1], referencia: idoso ? "Lipschitz, 1994" : "OMS, 1995 e 2000" };
}

/* Densidade corporal por dobras e conversão em gordura. */
const soma = (m: Medidas, ks: string[]) => ks.reduce((t, k) => t + (m[k] ?? NaN), 0);
const siri = (d: number) => 495 / d - 450;
type Protocolo = { nome: string; referencia: string; idade: [number, number]; dobras: Record<"feminino" | "masculino", string[]>; densidade: (s: number, idade: number, sexo: "feminino" | "masculino") => number };
const DW: Record<"feminino" | "masculino", [number, number, number][]> = {
  masculino: [[20, 1.162, 0.063], [30, 1.1631, 0.0632], [40, 1.1422, 0.0544], [50, 1.162, 0.07], [Infinity, 1.1715, 0.0779]],
  feminino: [[20, 1.1549, 0.0678], [30, 1.1599, 0.0717], [40, 1.1423, 0.0632], [50, 1.1333, 0.0612], [Infinity, 1.1339, 0.0645]],
};
const SETE = ["d_peitoral", "d_axilar", "d_triceps", "d_subescapular", "d_abdominal", "d_suprailiaca", "d_coxa"];
export const PROTOCOLOS: Record<string, Protocolo> = {
  durnin: { nome: "Durnin e Womersley, 4 dobras", referencia: "Durnin e Womersley, 1974. Conversão de Siri, 1961", idade: [17, 72],
    dobras: { feminino: ["d_biceps", "d_triceps", "d_subescapular", "d_suprailiaca"], masculino: ["d_biceps", "d_triceps", "d_subescapular", "d_suprailiaca"] },
    densidade: (s, i, x) => { const [, c, m] = DW[x].find(([ate]) => i < ate)!; return c - m * Math.log10(s); } },
  jp3: { nome: "Jackson e Pollock, 3 dobras", referencia: "Jackson e Pollock, 1978; Jackson, Pollock e Ward, 1980. Conversão de Siri, 1961", idade: [18, 55],
    dobras: { feminino: ["d_triceps", "d_suprailiaca", "d_coxa"], masculino: ["d_peitoral", "d_abdominal", "d_coxa"] },
    densidade: (s, i, x) => (x === "masculino" ? 1.10938 - 0.0008267 * s + 0.0000016 * s * s - 0.0002574 * i : 1.0994921 - 0.0009929 * s + 0.0000023 * s * s - 0.0001392 * i) },
  jp7: { nome: "Jackson e Pollock, 7 dobras", referencia: "Jackson e Pollock, 1978; Jackson, Pollock e Ward, 1980. Conversão de Siri, 1961", idade: [18, 61],
    dobras: { feminino: SETE, masculino: SETE },
    densidade: (s, i, x) => (x === "masculino" ? 1.112 - 0.00043499 * s + 0.00000055 * s * s - 0.00028826 * i : 1.097 - 0.00046971 * s + 0.00000056 * s * s - 0.00012828 * i) },
};
export function gorduraPorDobras(protocolo: string, m: Medidas, p: Pessoa): { valor: number } | { falta: string } {
  const d = PROTOCOLOS[protocolo];
  if (!d) return { falta: "Escolha o protocolo." };
  if (!p.sexo || p.idade === null) return { falta: "Informe sexo e nascimento no cadastro." };
  if (p.idade < d.idade[0] || p.idade > d.idade[1]) return { falta: `Este protocolo vale de ${d.idade[0]} a ${d.idade[1]} anos.` };
  const falta = d.dobras[p.sexo].filter((k) => !m[k]);
  if (falta.length) return { falta: `Falta medir: ${falta.map((k) => CAMPOS[k]![0].toLowerCase()).join(", ")}.` };
  const v = siri(d.densidade(soma(m, d.dobras[p.sexo]), p.idade, p.sexo));
  return v >= 1 && v <= 75 ? { valor: v } : { falta: "O resultado saiu da faixa possível. Confira as dobras." };
}
export function gordura(metodo: Metodo, protocolo: string | null, m: Medidas, p: Pessoa): { valor: number } | { falta: string } {
  const direto = { bioimpedancia: m.bio_gordura, ultrassom: m.us_gordura, densitometria: m.dxa_gordura }[metodo as "bioimpedancia"];
  if (metodo === "dobras") return gorduraPorDobras(protocolo ?? "", m, p);
  return direto ? { valor: direto } : { falta: metodo === "nenhum" || metodo === "foto" ? "" : "Preencha a gordura corporal deste método." };
}

/** Tudo o que sai das medidas, sem arredondar. */
export function resumo(m: Medidas, g: number | null, p: Pessoa) {
  const v = imc(m), h2 = m.altura ? (m.altura / 100) ** 2 : null;
  const massaGorda = g !== null && m.peso ? (m.peso * g) / 100 : null;
  return {
    imc: v, classe: v !== null ? classificarIMC(v, p.idade) : null,
    faixaPeso: h2 && (p.idade === null || p.idade >= 20) && (p.idade ?? 30) < 60 ? ([18.5 * h2, 24.9 * h2] as const) : null,
    rcq: m.c_cintura && m.c_quadril ? m.c_cintura / m.c_quadril : null,
    rce: m.c_cintura && m.altura ? m.c_cintura / m.altura : null,
    cmb: m.c_braco && m.d_triceps ? m.c_braco - Math.PI * (m.d_triceps / 10) : null,
    massaGorda, massaMagra: massaGorda !== null && m.peso ? m.peso - massaGorda : null,
  };
}
/** Diferença entre aparelhos não é mudança do corpo. */
export const comparavel = (a: { metodo: string; protocolo: string | null }, b: { metodo: string; protocolo: string | null }) => a.metodo === b.metodo && (a.metodo !== "dobras" || a.protocolo === b.protocolo);
