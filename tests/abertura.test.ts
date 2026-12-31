import { ATENDIMENTO, RECEPCAO } from "./papeis";
import { describe, expect, it } from "vitest";
import { abreHoje, diaDaAbertura, palavrasDe, partesDaLogo, pecasDe } from "@/nucleo/abertura";
/** Desenho de teste: cada bloco é [x, y, largura, altura]. */
const desenho = (...b: [number, number, number, number][]) => (x: number, y: number) => b.some(([a, c, w, h]) => x >= a && x < a + w && y >= c && y < c + h);
describe("abertura", () => {
  it("separa o símbolo do nome, e só quando há símbolo mesmo", () => {
    expect(partesDaLogo(desenho([6, 6, 84, 84], [120, 28, 220, 48]), 372, 96)).toEqual({ toda: { x: 6, y: 6, w: 334, h: 84 }, simbolo: { x: 6, y: 6, w: 84, h: 84 } });
    // Só o nome, com a primeira letra afastada: fica inteiro.
    expect(partesDaLogo(desenho([0, 20, 50, 50], [70, 20, 200, 50]), 300, 96)!.simbolo).toBeNull();
    expect(partesDaLogo(desenho([10, 10, 70, 70]), 96, 96)!.simbolo).toBeNull();
    expect(partesDaLogo(() => false, 96, 96)).toBeNull();
  });
  it("as palavras da equipe seguem as chaves, sem repetir", () => {
    const de = (...liberacoes: string[]) => palavrasDe({ funcao: "equipe", liberacoes });
    expect(de(...RECEPCAO).filter((p) => /anamnese|prontu|exame|plano|diário|antropo|assistente/i.test(p))).toEqual([]);
    expect(de(...ATENDIMENTO).filter((p) => /cobran|receb|assistente/i.test(p))).toEqual([]);
    expect(de()).toEqual(["Agenda", "Pacientes", "Tarefas"]);
    for (const l of [de(...RECEPCAO, ...ATENDIMENTO, "documentos", "assistente"), palavrasDe({ funcao: "nutricionista" }), palavrasDe({ funcao: "paciente" })]) expect(new Set(l).size).toBe(l.length);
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
