import { describe, expect, it } from "vitest";
import { linhasDoDiario, montarMeses, montarQuadro, parear, type Avaliada } from "@/nucleo/evolucao";
import { CAMPOS } from "@/nucleo/medidas";
const l: Avaliada[] = [
  { id: "1", data: "2026-08-30", medidas: { peso: 70.2, c_cintura: 80, bio_gordura: 30 }, gordura: 30, metodo: "bioimpedancia" },
  { id: "2", data: "2026-10-29", medidas: { peso: 69, c_cintura: 80, d_coxa: 20 }, gordura: 27, metodo: "dobras", protocolo: "jp3" },
  { id: "3", data: "2026-12-18", medidas: { peso: 68.1, bio_gordura: 28 }, gordura: 28, metodo: "bioimpedancia" },
];
describe("comparar avaliações no espaço do paciente", () => {
  it("compara na ordem do tempo, seja qual for a escolha", () => {
    const q = montarQuadro(l, CAMPOS, []), esperado = [{ nome: "Gordura corporal (%)", antes: 30, depois: 28, diferenca: -2 }, { nome: "Peso (kg)", antes: 70.2, depois: 68.1, diferenca: -2.1 }];
    expect(parear(q, 0, 2).linhas).toEqual(esperado);
    expect(parear(q, 2, 0).linhas).toEqual(esperado);
  });
  it("não compara gordura medida de formas diferentes", () => {
    const r = parear(montarQuadro(l, CAMPOS, []), 0, 1);
    expect(r.metodosDiferentes).toBe(true);
    expect(r.linhas.map((x) => x.nome)).toEqual(["Peso (kg)", "Cintura (cm)"]);
  });
  it("dobras só se comparam com a mesma fórmula registrada", () => {
    const d = (protocolo?: string): Avaliada => ({ id: "x", data: "2026-01-01", gordura: 25, metodo: "dobras", protocolo });
    const muda = (a: Avaliada, b: Avaliada) => parear(montarQuadro([a, b], CAMPOS, []), 0, 1).metodosDiferentes;
    expect([muda(d("jp3"), d("jp3")), muda(d("jp3"), d("jp7")), muda(d(), d())]).toEqual([false, true, true]);
  });
  it("sem falar de peso, o número nem chega à tela", () => {
    expect(JSON.stringify(montarQuadro(l, CAMPOS, ["peso"]))).not.toMatch(/Peso|70\.2|68\.1/);
  });
});
describe("comparar meses", () => {
  const ms = montarMeses(["2026-07-02", "2026-07-30", "2026-12-18"], [{ mes: "2026-07", registros: 10, dias: 5, agua: 1500 }, { mes: "2026-09", registros: 4, dias: 2, agua: null }]);
  it("conta os meses seguidos e usa a última avaliação de cada um", () => {
    expect(ms.map((m) => [m.mes, m.numero, m.avaliacao])).toEqual([["2026-07", 1, 1], ["2026-09", 3, null], ["2026-12", 6, 2]]);
  });
  it("compara o diário mesmo sem avaliação no mês", () => {
    expect(linhasDoDiario(ms[0]!, ms[1]!).map((l) => [l.nome, l.antes, l.depois])).toEqual([["Dias com registro", 5, 2], ["Registros no diário", 10, 4], ["Água por dia (ml)", 1500, null]]);
  });
});
