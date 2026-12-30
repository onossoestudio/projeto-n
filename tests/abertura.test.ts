import { describe, expect, it } from "vitest";
import { PALAVRAS, abreHoje, diaDaAbertura, pecasDe } from "@/nucleo/abertura";
describe("abertura", () => {
  it("a secretária não vê palavra de área clínica nem a estagiária de dinheiro", () => {
    expect(PALAVRAS.secretaria.filter((p) => /anamnese|prontu|exame|plano|diário|antropo|assistente/i.test(p))).toEqual([]);
    expect(PALAVRAS.estagiaria.filter((p) => /cobran|financ|receb|assistente/i.test(p))).toEqual([]);
    for (const l of Object.values(PALAVRAS)) expect(new Set(l).size).toBe(l.length);
  });
  it("toca uma vez por dia, das 06:00 em diante, no horário de Brasília", () => {
    const em = (h: string) => new Date(`2026-12-30T${h}:00-03:00`);
    expect([abreHoje(em("05:59"), "2026-12-28"), abreHoje(em("06:00"), "2026-12-29"), abreHoje(em("23:30"), undefined)]).toEqual([false, true, true]);
    expect(abreHoje(em("22:00"), diaDaAbertura(em("06:01")))).toBe(false);
    // Entrou às 2h da manhã: às 8h ainda vê a abertura do dia.
    expect(diaDaAbertura(em("02:00"))).toBe("2026-12-29");
    expect(abreHoje(em("08:00"), diaDaAbertura(em("02:00")))).toBe(true);
  });
  it("só busca arquivos fixos do próprio app", () => {
    expect(pecasDe('<script src="/_next/static/chunks/a1.js"></script>\\"/_next/static/chunks/a1.js\\" "/_next/static/chunks/b.css" "/api/arquivos/x.js" https://fora.com/x.js')).toEqual(["/_next/static/chunks/a1.js", "/_next/static/chunks/b.css"]);
  });
});
