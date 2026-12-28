import { describe, expect, it } from "vitest";
import { ENTRADAS_PADRAO, calcular, type Entradas } from "../src/nucleo/energia";
import { posicao } from "../src/nucleo/exames";
import { idadeGestacional } from "../src/nucleo/gestacao";
import { classificarIMC, gordura, imc } from "../src/nucleo/medidas";
import { referencia, somar } from "../src/nucleo/nutrientes";
import { diferenca, gramasEquivalentes, mudancas, nutrientesDaReceita, pendencias, totalDia, type Comida, type Conteudo } from "../src/nucleo/plano";
import { lacunas } from "../src/nucleo/documentos";
import { resultadoDe } from "../src/nucleo/pontuacao";

const e = (x: Partial<Entradas>) => calcular({ ...ENTRADAS_PADRAO, peso: 70, altura: 175, idade: 30, sexo: "masculino", ...x });
describe("energia", () => {
  it("Mifflin e Harris-Benedict batem com a conta feita à mão", () => {
    expect(e({}).basal).toBeCloseTo(1648.75, 2);
    expect(e({ formula: "harris" }).basal).toBeCloseTo(1695.667, 2);
    expect(e({}).total).toBeCloseTo(1648.75 * 1.4, 2);
  });
  it("EER não recebe fator de atividade nem exercício de novo", () => {
    const base = e({ formula: "eer_adulto", nivel: "ativo" });
    const com = e({ formula: "eer_adulto", nivel: "ativo", fator: 2, atividades: [{ id: "a", tipo: "corrida", met: 8, minutos: 60, vezes: 7 }] });
    expect(base.total).toBeCloseTo(1004.82 - 324.9 + 1141 + 1113.7, 2);
    expect(com.total).toBe(base.total);
    expect(com.avisos.join()).toMatch(/já inclui atividade/);
  });
  it("dado ausente não vira zero", () => {
    const r = e({ peso: null });
    expect(r.total).toBeNull();
    expect(r.falta).toContain("peso");
  });
  it("avisa meta abaixo do basal", () => expect(e({ ajuste: -1000 }).avisos.join()).toMatch(/abaixo do gasto basal/));
});
describe("medidas", () => {
  it("classifica pelo IMC sem arredondar", () => {
    const v = imc({ peso: 72.2, altura: 170 })!; // 24,98: arredondado seria 25
    expect(classificarIMC(v, 30)!.nome).toBe("Peso adequado");
    expect(classificarIMC(25, 30)!.nome).toBe("Sobrepeso");
    expect(classificarIMC(22, 12)).toBeNull();
    expect(classificarIMC(27, 65)!.nome).toBe("Peso adequado");
  });
  it("gordura por dobras, Durnin e Womersley com Siri", () => {
    const r = gordura("dobras", "durnin", { d_biceps: 5, d_triceps: 12, d_subescapular: 15, d_suprailiaca: 18 }, { sexo: "masculino", idade: 30 });
    expect("valor" in r && r.valor).toBeCloseTo(495 / (1.1422 - 0.0544 * Math.log10(50)) - 450, 6);
  });
  it("não calcula fora da idade ou com dobra faltando", () => {
    expect(gordura("dobras", "jp3", { d_triceps: 10 }, { sexo: "feminino", idade: 30 })).toHaveProperty("falta");
    expect(gordura("dobras", "durnin", { d_biceps: 5, d_triceps: 12, d_subescapular: 15, d_suprailiaca: 18 }, { sexo: "masculino", idade: 12 })).toHaveProperty("falta");
  });
});
describe("gestação, exames e pontos", () => {
  it("conta a idade gestacional pelas três bases", () => {
    expect(idadeGestacional({ base: "dum", data_base: "2026-01-01", semanas: null, dias: null }, "2026-03-13")).toMatchObject({ semanas: 10, resto: 1, prevista: "2026-10-08" });
    expect(idadeGestacional({ base: "dpp", data_base: "2026-10-08", semanas: null, dias: null }, "2026-03-13").semanas).toBe(10);
    expect(idadeGestacional({ base: "ultrassom", data_base: "2026-03-13", semanas: 10, dias: 1 }, "2026-03-13").prevista).toBe("2026-10-08");
  });
  it("posição usa a faixa do laudo e só ela", () => {
    expect(posicao({ valor: 10, minimo: 12, maximo: 16 })).toBe("Abaixo da faixa");
    expect(posicao({ valor: 12, minimo: 12, maximo: 16 })).toBe("Dentro da faixa");
    expect(posicao({ valor: 12, minimo: null, maximo: null })).toBeNull();
  });
  it("só classifica questionário completo", () => {
    const ps = [{ id: "f", tipo: "titulo" as const, texto: "Faixas: 0-1 baixo; 2-4 alto" }, ...["a", "b"].map((id) => ({ id, tipo: "unica" as const, texto: id, opcoes: ["Não (0)", "Sim (2)"] }))];
    expect(resultadoDe(ps, { a: "Sim (2)" })).toEqual({ pontos: 2, completo: false, faixa: undefined });
    expect(resultadoDe(ps, { a: "Sim (2)", b: "Sim (2)" })).toEqual({ pontos: 4, completo: true, faixa: "alto" });
  });
});
describe("plano", () => {
  const c = (id: string, n: Comida["n"]): Comida => ({ id, tipo: "alimento", nome: id, grupo: null, fonte: "TACO", n, medidas: [] });
  const d = { a: c("a", { kcal: 100, ptn: 10, cho: 5, lip: 4, ca: 50 }), b: c("b", { kcal: 200, ptn: 5, cho: 40, lip: 2 }) };
  const it1 = (id: string, gramas: number) => ({ chave: id, tipo: "alimento" as const, id, gramas, medida: "", subs: [] });
  const op = (id: string, itens: ReturnType<typeof it1>[]) => ({ id, nome: "", texto: "", itens, foto: null, observacao: "" });
  const plano = (...ops: ReturnType<typeof op>[]): Conteudo => ({ refeicoes: [{ id: "r", nome: "Almoço", hora: "", opcoes: ops }], agua: null, observacoes: "" });
  it("sem dado é contado à parte e não vira zero", () => {
    const t = somar([{ n: d.a.n, gramas: 200 }, { n: d.b.n, gramas: 100 }]);
    expect(t.kcal).toEqual({ valor: 400, semDado: 0 });
    expect(t.ca).toEqual({ valor: 100, semDado: 1 });
  });
  it("opção alternativa não soma no dia", () => expect(totalDia(plano(op("1", [it1("a", 100)]), op("2", [it1("b", 100)])), d).kcal.valor).toBe(100));
  it("substituto iguala o critério e mostra a diferença", () => {
    expect(gramasEquivalentes(d.a, 100, d.b, "kcal")).toBe(50);
    expect(gramasEquivalentes(d.a, 100, c("x", {}), "kcal")).toBeNull();
    expect(diferenca(d.a, 100, d.b, 50).find((x) => x.k === "ptn")!.v).toBeCloseTo(-7.5);
  });
  it("receita com ingrediente sem dado fica sem dado", () => {
    const { n, peso } = nutrientesDaReceita([{ id: "a", gramas: 100 }, { id: "b", gramas: 100 }], d);
    expect(peso).toBe(200); expect(n.kcal).toBeCloseTo(150); expect(n.ca).toBeUndefined();
  });
  it("refeição vazia impede e mudança é descrita", () => {
    expect(pendencias(plano(op("1", [])), d)).toEqual(["Almoço está vazia."]);
    expect(mudancas(plano(op("1", [it1("a", 100)])), plano(op("1", [it1("a", 150)])))).toBe("Mudou: Almoço.");
  });
  it("referência muda por idade, sexo e gestação", () => {
    expect(referencia("feminino", 30)!.fe!.valor).toBe(18);
    expect(referencia("feminino", 30, "gestante")!.fe!.valor).toBe(27);
    expect(referencia("masculino", 70)!.vd!.valor).toBe(15);
    expect(referencia("masculino", 71)!.vd!.valor).toBe(20);
    expect(referencia(null, 30)).toBeNull();
  });
  it("acha lacunas do documento", () => expect(lacunas("Em [data], ____ e [data]")).toEqual(["[data]", "____"]));
});
