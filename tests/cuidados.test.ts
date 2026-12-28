import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { citaPeso, conflito, conflitosDaComida, conflitosDoPlano, outraAlergia, trava, type Alergia } from "@/nucleo/alergia";
import { avaliar, classificar, diasDeVida, escore, lms, percentil, valorEm } from "@/nucleo/crescimento";
import type { Comida, Conteudo } from "@/nucleo/plano";
import { boasVindas, evitadas, lerVoz, porcao, resposta } from "@/nucleo/voz";

const a = (id: string): Alergia => ({ id, nome: id });
const nivel = (id: string, nome: string) => conflito(a(id), [nome])?.nivel ?? null;

describe("curvas da OMS", () => {
  // Valores das colunas SD da planilha oficial, que não foram copiadas para o app.
  it.each([
    ["imc", "feminino", 400, [[-3, 12.626], [-2, 13.686], [0, 16.214], [2, 19.444], [3, 21.403]]],
    ["peso", "masculino", 900, [[-3, 9.316], [-2, 10.463], [1, 14.875], [2, 16.745], [3, 18.861]]],
    ["estatura", "feminino", 800, [[-3, 77.652], [-1, 84.341], [2, 94.374]]],
    ["imc", "masculino", 121 * 30.4375, [[-3, 12.796], [-2, 13.759], [1, 18.532], [2, 21.483], [3, 26.231]]],
    ["estatura", "feminino", 111 * 30.4375, [[-3, 115.458], [-2, 121.643], [2, 146.381]]],
  ] as const)("%s %s no dia %d bate com a tabela", (ind, sexo, dia, pares) => {
    const t = lms(ind, sexo, dia)!;
    for (const [z, y] of pares) { expect(valorEm(t, z)).toBeCloseTo(y, 2); expect(escore(ind, t, y)).toBeCloseTo(z, 2); }
  });
  it("além de 3 desvios usa a distância fixa da OMS", () => {
    expect(escore("imc", lms("imc", "feminino", 400)!, 23.362)).toBeCloseTo(4, 2); // coluna SD4
    expect(escore("peso", lms("peso", "masculino", 900)!, 8.168)).toBeCloseTo(-4, 2);
  });
  it("peso por idade de 5 a 10 anos bate com a tabela de 2007 da OMS", () => {
    const m = (meses: number) => meses * 30.4375, em = (s: "feminino" | "masculino", meses: number, z: number) => valorEm(lms("peso", s, m(meses))!, z);
    expect(em("feminino", 61, 0)).toBeCloseTo(18.258, 2); expect(em("feminino", 120, 2)).toBeCloseTo(46.89, 1);
    expect(em("masculino", 61, -2)).toBeCloseTo(14.367, 2); expect(em("masculino", 120, 0)).toBeCloseTo(31.159, 2);
  });
  it("não inventa fora da faixa", () => {
    expect(lms("peso", "feminino", 121 * 30.4375)).toBeNull();
    expect(lms("imc", "feminino", 19.5 * 365.25)).toBeNull();
    expect(lms("imc", "feminino", -1)).toBeNull();
    expect(lms("imc", "feminino", 1857)).not.toBeNull();
    expect(avaliar("feminino", 400, {})).toEqual([]);
  });
  it("classifica pelos cortes do SISVAN, com nomes por idade", () => {
    expect([-3.01, -3, -2, 1, 1.01, 2.01, 3.01].map((z) => classificar("imc", z, 1000))).toEqual(["Magreza acentuada", "Magreza", "Eutrofia", "Eutrofia", "Risco de sobrepeso", "Sobrepeso", "Obesidade"]);
    expect([1.01, 2.01, 3.01].map((z) => classificar("imc", z, 3000))).toEqual(["Sobrepeso", "Obesidade", "Obesidade grave"]);
    expect(classificar("estatura", -2.5, 1000)).toBe("Baixa estatura para a idade");
  });
  it("conta dias e percentil", () => {
    expect(diasDeVida("2025-01-01", "2026-01-01")).toBe(365);
    expect(percentil(0)).toBeCloseTo(50, 3); expect(percentil(-2)).toBeCloseTo(2.275, 2); expect(percentil(1)).toBeCloseTo(84.134, 2);
  });
});
describe("alergias", () => {
  const taco = JSON.parse(readFileSync("src/db/migracoes/005_taco.sql", "utf8").split("$taco$")[1]!) as { nome: string; grupo: string }[];
  it("pega sinônimos e preparações", () => {
    for (const n of ["Queijo, minas, frescal", "Iogurte, natural", "Bebida láctea, pêssego", "Whey protein", "Creme de Leite", "Manteiga, com sal", "Estrogonofe de frango"]) expect(nivel("leite", n), n).toBe("contem");
    for (const n of ["Maionese, tradicional com ovos", "Bife à cavalo, com contra filé", "Quindim", "Frango, filé, à milanesa"]) expect(nivel("ovo", n), n).toBe("contem");
    for (const n of ["Pão, trigo, francês", "Quibe, assado", "Farinha, de rosca", "Shoyu", "Cerveja, pilsen 2"]) expect(nivel("trigo", n), n).toBe("contem");
    for (const n of ["Paçoca, amendoim", "Vatapá"]) expect(nivel("amendoim", n), n).toBe("contem");
    for (const n of ["Acarajé", "Tacacá", "Camarão à baiana"]) expect(nivel("crustaceos", n), n).toBe("contem");
    expect(nivel("trigo", "Aveia, flocos, crua")).toBe("pode");
    expect(nivel("amendoim", "Lentilha, cozida")).toBe("conferir");
    expect(nivel("latex", "Banana, prata, crua")).toBe("conferir");
  });
  it("não confunde nomes parecidos", () => {
    for (const n of ["Leite, de coco", "Couve, manteiga, crua", "Soja, queijo (tofu)", "Iogurte de coco", "Arroz, tipo 1, cozido", "Vitamina D 2000 UI"]) expect(nivel("leite", n), n).toBeNull();
    for (const n of ["Pão, de queijo, assado", "Biscoito, polvilho doce", "Mandioca, cozida", "Farinha, de mandioca, torrada", "Fruta-pão, crua"]) expect(nivel("trigo", n), n).toBeNull();
    expect(nivel("soja", "Óleo, de soja")).toBe("conferir");
    expect(nivel("lactose", "Leite sem lactose")).toBe("conferir");
    expect(nivel("leite", "Leite sem lactose")).toBe("contem");
    expect(nivel("leite", "Preparar sem leite")).toBeNull();
  });
  it("todo leite, ovo e pescado da TACO trava", () => {
    const solto = (id: string, grupo: string) => taco.filter((t) => t.grupo === grupo && nivel(id, t.nome) !== "contem").map((t) => t.nome);
    expect(solto("leite", "Leite e derivados")).toEqual([]);
    expect(solto("ovo", "Ovos e derivados")).toEqual([]);
    expect(taco.filter((t) => t.grupo === "Pescados e frutos do mar" && nivel("peixe", t.nome) !== "contem" && nivel("crustaceos", t.nome) !== "contem").map((t) => t.nome)).toEqual([]);
  });
  it("aceita alergia escrita à mão, no plural e com acento", () => {
    expect(conflito(outraAlergia("Morangos"), ["Morango, cru"])?.nivel).toBe("contem");
    expect(conflito(outraAlergia("Camarão"), ["Lagosta grelhada"])?.nivel).toBe("conferir");
    expect(conflito(outraAlergia("C++ (teste)"), ["Arroz"])).toBeNull();
  });
  const c = (id: string, nome: string, dentro?: string[]): Comida => ({ id, tipo: dentro ? "receita" : "alimento", nome, grupo: null, fonte: "", n: { kcal: 100 }, medidas: [], dentro });
  it("olha dentro da receita e muda a chave quando o conflito muda", () => {
    const [x] = conflitosDaComida([a("ovo")], c("r", "Panqueca da casa", ["Farinha, de trigo", "Ovo, de galinha, inteiro, cru"]));
    expect(x).toMatchObject({ nivel: "contem", termo: "ovo" }); expect(trava(x!)).toBe(true);
    expect(conflitosDaComida([a("ovo")], c("r", "Panqueca da casa", ["Farinha, de trigo"]))[0]!.chave).not.toBe(x!.chave);
  });
  it("confere substitutos, todas as opções, textos e prescrições", () => {
    const item = (id: string, subs: string[] = []) => ({ chave: id, tipo: "alimento" as const, id, gramas: 50, medida: "", subs: subs.map((s) => ({ chave: s, tipo: "alimento" as const, id: s, gramas: 50, medida: "" })) });
    const op = (id: string, itens: ReturnType<typeof item>[], texto = "") => ({ id, nome: "", texto, itens, foto: null, observacao: "" });
    const plano: Conteudo = { agua: null, observacoes: "", refeicoes: [{ id: "1", nome: "Café", hora: "", opcoes: [op("a", [item("pera", ["queijo"])]), op("b", [], "Um copo de leite morno")] }] };
    const d = { pera: c("pera", "Pêra, Park, crua"), queijo: c("queijo", "Queijo, prato") };
    const r = conflitosDoPlano([a("leite")], plano, d, [{ titulo: "Whey", texto: "30 g após o treino" }]);
    expect(r.map((x) => x.alimento).sort()).toEqual(["Queijo, prato", "Whey", "texto da refeição"].sort());
    plano.refeicoes[0]!.opcoes[1]!.texto = "Dois copos de leite morno";
    expect(conflitosDoPlano([a("leite")], plano, d).find((x) => x.alimento === "texto da refeição")!.chave).not.toBe(r.find((x) => x.alimento === "texto da refeição")!.chave);
    expect(conflitosDoPlano([], plano, d)).toEqual([]);
  });
  it("percebe texto que cita peso", () => {
    for (const t of ["Meta: perder 3 kg", "Cerca de 1800 kcal", "Seu IMC", "vamos emagrecer", "Subir na balança"]) expect(citaPeso(t), t).toBe(true);
    for (const t of ["Arroz integral, 100 g", "Pesquisar receitas", "Dormir 8 horas"]) expect(citaPeso(t), t).toBe(false);
  });
});
describe("voz e troca", () => {
  const arroz: Comida = { id: "1", tipo: "alimento", nome: "Arroz, integral, cozido", grupo: null, fonte: "TACO", n: { kcal: 124, cho: 25.8 }, medidas: [] };
  const batata: Comida = { id: "2", tipo: "alimento", nome: "Batata, inglesa, cozida", grupo: null, fonte: "TACO", n: { kcal: 52 }, medidas: [{ nome: "colher de sopa", gramas: 30 }] };
  it("calcula pela tabela e escreve em medida caseira", () => {
    const r = resposta("Ana", arroz, 100, batata, "kcal", lerVoz(null), false);
    expect(r).toMatchObject({ gramas: 238 });
    expect("texto" in r && r.texto).toContain("8 colheres de sopa (cerca de 240 g)");
    expect("texto" in r && r.texto).toContain("energia");
    const s = resposta("Ana", arroz, 100, batata, "kcal", lerVoz(null), true);
    expect("texto" in s && s.texto).not.toContain("energia");
    expect(resposta("Ana", arroz, 100, batata, "cho", lerVoz(null), false)).toHaveProperty("falta");
  });
  it("meia medida e plural", () => {
    const m = (nome: string, gramas: number): Comida => ({ ...batata, medidas: [{ nome, gramas }] });
    expect(porcao(m("copo", 200), 100)).toBe("meio copo (cerca de 100 g)");
    expect(porcao(m("porção", 50), 100)).toBe("2 porções (cerca de 100 g)");
    expect(porcao(m("fatia", 50), 75)).toBe("1,5 fatia (cerca de 75 g)");
    expect(porcao({ ...batata, medidas: [] }, 7.4)).toBe("7 g");
  });
  it("usa as respostas dela e avisa sobre palavras evitadas", () => {
    const v = lerVoz({ historia: "Sou nutri há dez anos", evitar: "dieta, furar", assinatura: "Bia", tom: "direto" });
    expect(boasVindas("Ana", v)).toContain("Sou nutri há dez anos."); expect(boasVindas("Ana", v)).toMatch(/Bia$/);
    expect(evitadas("Sua Dieta começou", v.evitar)).toEqual(["dieta"]); expect(evitadas("Dietas", v.evitar)).toEqual([]);
    expect(lerVoz({ tom: "gritado" }).tom).toBe("acolhedor");
  });
});
