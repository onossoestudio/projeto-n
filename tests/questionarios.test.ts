import { describe, expect, it } from "vitest";
import { Perguntas, type Respostas } from "@/nucleo/formulario";
import { resultadoDe } from "@/nucleo/pontuacao";
import { QUESTIONARIOS, ipaq, pedeAtencao } from "@/nucleo/questionarios";
const de = (nome: string) => QUESTIONARIOS.find((q) => q.nome.startsWith(nome))!.perguntas;
const todas = (id: string, n: number, opcao: string) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`${id}_${i + 1}`, opcao]));
const t = (v: [number, number], m: [number, number], c: [number, number]) => ({ ipaq_1a: v[0], ipaq_1b: v[1], ipaq_2a: m[0], ipaq_2b: m[1], ipaq_3a: c[0], ipaq_3b: c[1] });
describe("questionários oficiais", () => {
  it("cabem no formato do app", () => { for (const q of QUESTIONARIOS) expect(Perguntas.safeParse(q.perguntas).success, q.nome).toBe(true); });
  it("PHQ-9 vai de 0 a 27, com todas as faixas", () => {
    expect(resultadoDe(de("PHQ-9"), todas("phq9", 9, "Quase todos os dias (3)"))).toEqual({ pontos: 27, completo: true, faixa: "Sintomas graves" });
    expect(resultadoDe(de("PHQ-9"), todas("phq9", 9, "Vários dias (1)"))).toMatchObject({ pontos: 9, faixa: "Sintomas leves" });
    expect(resultadoDe(de("PHQ-9"), todas("phq9", 9, "Mais da metade dos dias (2)"))).toMatchObject({ pontos: 18, faixa: "Sintomas moderadamente graves" });
    expect(resultadoDe(de("PHQ-9"), todas("phq9", 8, "Vários dias (1)"))).toMatchObject({ completo: false, faixa: undefined });
  });
  it("GAD-7 vai de 0 a 21", () => expect(resultadoDe(de("GAD-7"), todas("gad7", 7, "Quase todos os dias (3)"))).toEqual({ pontos: 21, completo: true, faixa: "Sintomas graves" }));
  it("qualquer resposta positiva na pergunta 9 pede atenção", () => {
    expect(pedeAtencao({ phq9_9: "Vários dias (1)" })).toBe(true);
    for (const r of [{ phq9_9: "Nenhuma vez (0)" }, { phq9_9: null }, {}, { phq9_8: "Quase todos os dias (3)" }] as Respostas[]) expect(pedeAtencao(r)).toBe(false);
  });
  it("IPAQ segue o protocolo de 2005", () => {
    expect(ipaq(t([3, 60], [0, 0], [2, 30]))).toEqual({ met: 1638, nivel: "Moderado" });
    expect(ipaq(t([3, 65], [0, 0], [0, 0]))).toEqual({ met: 1560, nivel: "Alto" });
    expect(ipaq(t([0, 0], [0, 0], [5, 30]))).toEqual({ met: 495, nivel: "Moderado" });
    expect(ipaq(t([0, 0], [2, 30], [2, 30]))).toEqual({ met: 438, nivel: "Baixo" });
    expect(ipaq(t([0, 0], [1, 720], [6, 10]))).toEqual({ met: 918, nivel: "Moderado" }); // exemplo do protocolo: sem o teto daria "alto"
    expect(ipaq(t([0, 0], [0, 0], [7, 9]))).toEqual({ met: 0, nivel: "Baixo" });
    for (const x of [t([8, 30], [0, 0], [0, 0]), t([1, 600], [1, 300], [1, 100]), { ipaq_1a: 3 }]) expect(ipaq(x)).toHaveProperty("falta");
    expect(ipaq({})).toBeNull();
  });
});
