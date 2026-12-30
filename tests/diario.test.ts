import { describe, expect, it } from "vitest";
import { EM_ORDEM, abaDe } from "@/componentes/paciente/funcoes";
import { paraComprar } from "@/nucleo/coccao";
import { NAO, OUTRA, escolhasDe, lerItem, lerRefeicao, porcoesDe, porDia, resumoDasPorcoes, semRepetir } from "@/nucleo/diario";
const linha = "Arroz, tipo 1, cozido: 3 colheres (75 g). Pode trocar por: Batata, inglesa, cozida, 1 unidade (140 g); Mandioca, cozida, 90 g";
describe("registro da refeição", () => {
  it("lê o alimento, a quantidade e cada troca do plano entregue", () => {
    expect(lerItem(linha)).toEqual({ nome: "Arroz, tipo 1, cozido", quanto: "3 colheres (75 g)", trocas: [{ nome: "Batata, inglesa, cozida", quanto: "1 unidade (140 g)" }, { nome: "Mandioca, cozida", quanto: "90 g" }] });
    expect(lerItem("Beber água")).toBeNull();
  });
  it("guarda o que estava previsto só quando a pessoa mudou algo", () => {
    const o = lerRefeicao({ nome: "Almoço", hora: "12:00", blocos: [{ t: "lista", itens: [linha, "Feijão: 1 concha (100 g)", "Alface: 20 g", "Laranja: 1 unidade"] }, { t: "nota", texto: "Coma devagar" }] }).opcoes[0]!, e = escolhasDe(o);
    expect(o.notas).toEqual(["Coma devagar"]);
    e[0] = { qual: 1, nome: "", quanto: "1 unidade (140 g)" }; e[1] = { ...e[1]!, quanto: "2 conchas" }; e[2] = { ...e[2]!, qual: NAO };
    const p = porcoesDe(o, e, []); if ("falta" in p) throw new Error();
    expect(p.porcoes.map((x) => [x.nome, x.quanto, x.plano, x.nao])).toEqual([["Batata, inglesa, cozida", "1 unidade (140 g)", "Arroz, tipo 1, cozido: 3 colheres (75 g)", false], ["Feijão", "2 conchas", "Feijão: 1 concha (100 g)", false], ["Alface", "", "Alface: 20 g", true], ["Laranja", "1 unidade", null, false]]);
    expect(resumoDasPorcoes(p.porcoes)).not.toMatch(/Alface/);
    e[3] = { qual: OUTRA, nome: " ", quanto: "" }; expect(porcoesDe(o, e, [])).toEqual({ falta: "Laranja" });
  });
  it("separa refeições de mesmo nome e agrupa por dia", () => {
    expect(semRepetir([{ nome: "Lanche", hora: "10:00" }, { nome: "Almoço", hora: "12:00" }, { nome: "Lanche", hora: "16:00" }]).map((r) => r.nome)).toEqual(["Lanche, 10:00", "Almoço", "Lanche, 16:00"]);
    const d = (s: string) => ({ quando: new Date(s) });
    expect(porDia([d("2026-12-30T15:00Z"), d("2026-12-30T10:00Z"), d("2026-12-29T10:00Z")], (x) => x.toISOString().slice(0, 10)).map(([k, l]) => [k, l.length])).toEqual([["2026-12-30", 2], ["2026-12-29", 1]]);
  });
});
describe("lista de compras", () => {
  it("soma cru e pronto do mesmo alimento, e só converte o que muda no preparo", () => {
    const l = paraComprar([{ nome: "Arroz, tipo 1, cozido", gramas: 281 }, { nome: "Arroz, tipo 1, cru", gramas: 100 }, { nome: "Banana, prata, crua", gramas: 300 }, { nome: "Batata, inglesa, cozida", gramas: 200 }]);
    const a = l.find((x) => x.nome.startsWith("Arroz"))!; expect(l).toHaveLength(3);
    expect(Math.round(a.cru)).toBe(200); expect(Math.round(a.pronto!)).toBe(562);
    expect(l.filter((x) => x.pronto === null).map((x) => x.cru).sort()).toEqual([200, 300]);
  });
});
describe("menu do paciente", () => {
  it("fica em ordem alfabética e toda tela marca a aba certa", () => {
    const n = EM_ORDEM.map((f) => f.nome); expect(n).toEqual([...n].sort((a, b) => a.localeCompare(b, "pt"))); expect(new Set(n).size).toBe(n.length);
    expect([abaDe("/app/exames"), abaDe("/app/monitoramento/x"), abaDe("/app/compras"), abaDe("/app/conta")]).toEqual(["/app/acompanhamento", "/app/comunicacao", "/app/plano", null]);
  });
});
