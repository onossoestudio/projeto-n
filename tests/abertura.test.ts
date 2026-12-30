import { describe, expect, it } from "vitest";
import { PALAVRAS, pecasDe } from "@/nucleo/abertura";
describe("abertura", () => {
  it("a secretária não vê palavra de área clínica nem a estagiária de dinheiro", () => {
    expect(PALAVRAS.secretaria.filter((p) => /anamnese|prontu|exame|plano|diário|antropo|assistente/i.test(p))).toEqual([]);
    expect(PALAVRAS.estagiaria.filter((p) => /cobran|financ|receb|assistente/i.test(p))).toEqual([]);
    for (const l of Object.values(PALAVRAS)) expect(new Set(l).size).toBe(l.length);
  });
  it("só busca arquivos fixos do próprio app", () => {
    expect(pecasDe('<script src="/_next/static/chunks/a1.js"></script>\\"/_next/static/chunks/a1.js\\" "/_next/static/chunks/b.css" "/api/arquivos/x.js" https://fora.com/x.js')).toEqual(["/_next/static/chunks/a1.js", "/_next/static/chunks/b.css"]);
  });
});
