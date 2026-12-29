import { describe, expect, it } from "vitest";
import { digitarPreco, fecharPreco, precoNumero, precoTexto } from "../src/nucleo/preco";
const teclar = (t: string, de = "") => [...t].reduce((a, c) => digitarPreco(a, a + c), de);
describe("campo de preço", () => {
  it("só entram números, com milhar e centavos", () => {
    expect(["250", "1500", "12,5", "1500,999", "abc", "-5", "R$ 80", "0050", ",5", "1e3", "123456789"].map((t) => teclar(t))).toEqual(["250", "1.500", "12,5", "1.500,99", "", "5", "80", "50", "0,5", "13", "1.234.567"]);
  });
  it("ponto digitado vira milhar ou centavo conforme o que vem depois", () => {
    expect(["1.500", "12.50", "12.5", "1.500,50", "1.234.567", "12."].map((t) => fecharPreco(teclar(t)))).toEqual(["1.500", "12,50", "12,50", "1.500,50", "1.234.567", "12"]);
    expect(precoNumero(teclar("12.50"))).toBe(12.5);
  });
  it("apagar refaz os pontos, sem virar centavo", () => {
    expect(digitarPreco("1.500", "1.50")).toBe("150");
    expect(digitarPreco("12.500", "12.50")).toBe("1.250");
  });
  it("entende valor colado", () => expect(["R$ 1.500,50", "1500.50", "1,500.00", "1.500"].map((t) => precoNumero(digitarPreco("", t)))).toEqual([1500.5, 1500.5, 1500, 1500]));
  it("vai e volta sem perder centavo", () => { for (const v of [0, 0.01, 250, 333.34, 1500.5, 9_999_999]) expect(precoNumero(precoTexto(v))).toBe(v); expect(precoTexto("1200.00")).toBe("1.200"); expect(precoTexto(null)).toBe(""); expect(precoNumero("")).toBeNaN(); });
});
