import { describe, expect, it } from "vitest";
import { montarParcelas, somarMeses } from "../src/nucleo/cobranca";
import { diaUtil } from "../src/nucleo/feriados";
import { cobranca, lerVoz } from "../src/nucleo/voz";
describe("parcelas", () => {
  it("sábado e domingo passam para segunda", () => expect(["2027-01-08", "2027-01-09", "2027-01-10", "2027-01-11"].map(diaUtil)).toEqual(["2027-01-08", "2027-01-11", "2027-01-11", "2027-01-11"]));
  it("mês curto usa o último dia", () => expect([1, 2, 13].map((n) => somarMeses("2026-12-31", n))).toEqual(["2027-01-31", "2027-02-28", "2028-01-31"]));
  it("a soma sempre fecha, o primeiro dia não muda e o Carnaval empurra o vencimento", () => {
    const l = montarParcelas(1000, 3, "2027-01-09");
    expect(l).toEqual([{ valor: 333.33, vencimento: "2027-01-09" }, { valor: 333.33, vencimento: "2027-02-10" }, { valor: 333.34, vencimento: "2027-03-09" }]);
    for (const [t, n, e] of [[1200, 5, 360], [0.25, 24, 0.01], [2160.07, 11, 99.99]] as const) expect(montarParcelas(t, n, "2027-01-04", e).reduce((s, p) => s + Math.round(p.valor * 100), 0)).toBe(Math.round(t * 100));
  });
  it("a entrada vence primeiro e as parcelas seguem nos meses seguintes", () => expect(montarParcelas(1000, 2, "2026-12-10", 300)).toEqual([{ valor: 300, vencimento: "2026-12-10", entrada: true }, { valor: 350, vencimento: "2027-01-11" }, { valor: 350, vencimento: "2027-02-10" }]));
  it("recusa conta que não fecha", () => { for (const a of [[100, 0], [100, 25], [0.05, 10], [100, 2, 100], [100, 2, 200], [100, 2, -1], [NaN, 2], [100, 2, NaN]] as [number, number, number?][]) expect(montarParcelas(a[0], a[1], "2027-01-04", a[2])).toEqual([]); expect(montarParcelas(100, 2, "")).toEqual([]); });
});
describe("mensagem de cobrança", () => {
  const base = { nome: "Lia", descricao: "Raiz, parcela 1 de 3", de: null, valor: "R$ 220,00", vencimento: "10/01/2027", link: "https://x.test/pagar#a" }, v = lerVoz({ assinatura: "Ana" });
  it("muda conforme o vencimento", () => {
    expect(cobranca({ ...base, quando: "antes" }, v)).toContain("vence em 10/01/2027");
    expect(cobranca({ ...base, quando: "hoje" }, v)).toContain("vence hoje");
    expect(cobranca({ ...base, quando: "atraso" }, v)).toMatch(/venceu em 10\/01\/2027[^]*comprovante[^]*#a[^]*Ana$/);
  });
  it("sem link não promete link, e diz de quem é quando o responsável paga", () => { const t = cobranca({ ...base, de: "Téo", link: null, quando: "antes" }, v); expect(t).not.toMatch(/link/); expect(t).toContain("de Téo"); });
});
