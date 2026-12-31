import { ATENDIMENTO, RECEPCAO } from "./papeis";
import { describe, expect, it } from "vitest";
import { achar, destinosDe } from "@/nucleo/busca";
import { diaUtil, feriado, pascoa } from "@/nucleo/feriados";
import { FONTES, REMEDIOS, conhecido, interacoesDoPlano, lerRemedio, orientacoesDe } from "@/nucleo/interacoes";
import { Conteudo, type Despensa } from "@/nucleo/plano";
import { opiniao, parabens, lerVoz } from "@/nucleo/voz";
describe("feriados", () => {
  it("acha a Páscoa e o que depende dela", () => {
    expect([2024, 2025, 2026, 2027].map(pascoa)).toEqual(["2024-03-31", "2025-04-20", "2026-04-05", "2027-03-28"]);
    expect(feriado("2027-03-26")).toMatchObject({ lei: true }); expect(feriado("2027-02-09")).toMatchObject({ lei: false }); expect(feriado("2027-05-27")).toMatchObject({ lei: false });
    expect(feriado("2023-11-20")).toBeNull(); expect(feriado("2024-11-20")).toMatchObject({ lei: true }); expect(feriado("2027-03-10")).toBeNull();
  });
  it("vencimento passa para o próximo dia útil", () => { expect(diaUtil("2027-01-01")).toBe("2027-01-04"); expect(diaUtil("2026-12-30")).toBe("2026-12-30"); });
});
describe("busca rápida", () => {
  const nomes = (l: { nome: string }[]) => l.map((x) => x.nome), tudo = { restricoes: [] as string[], liberacoes: [] as string[] };
  it("cada pessoa acha só o que abre", () => {
    const sec = destinosDe({ funcao: "equipe", restricoes: [], liberacoes: RECEPCAO }), est = destinosDe({ funcao: "equipe", restricoes: [], liberacoes: ATENDIMENTO }), nutri = destinosDe({ funcao: "nutricionista", ...tudo });
    for (const h of ["/biblioteca", "/diario", "/assistente", "/lixeira", "/gestao/satisfacao", "/ajustes"]) expect(sec.some((d) => d.href === h)).toBe(false);
    expect(est.some((d) => d.href.startsWith("/gestao") || d.href === "/agenda/nova" || d.href === "/pacientes/novo")).toBe(false);
    expect(nutri.length).toBeGreaterThan(sec.length);
  });
  it("o que a nutricionista desliga some da busca", () => {
    const l = destinosDe({ funcao: "equipe", restricoes: [], liberacoes: ["cadastro"] });
    expect(l.some((d) => ["/gestao", "/gestao/cobrancas", "/agenda/nova", "/gestao/espera"].includes(d.href))).toBe(false); expect(l.some((d) => d.href === "/agenda")).toBe(true);
  });
  it("procura sem acento, por sinônimo e com o nome na frente", () => {
    const l = destinosDe({ funcao: "nutricionista", ...tudo });
    expect(nomes(achar(l, "aniversario"))[0]).toBe("Aniversários"); expect(nomes(achar(l, "gemini"))).toEqual(["Inteligência artificial"]); expect(nomes(achar(l, "marcar cons"))[0]).toBe("Marcar consulta"); expect(achar(l, "zzz")).toEqual([]);
  });
});
describe("remédio e alimento", () => {
  const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`, comida = (n: number, nome: string, dentro?: string[]) => ({ id: id(n), tipo: "alimento" as const, nome, grupo: null, fonte: "x", n: {} as never, medidas: [], dentro });
  const d: Despensa = { [id(1)]: comida(1, "Suco de toranja"), [id(2)]: comida(2, "Couve, manteiga, refogada"), [id(3)]: comida(3, "Banana, prata, crua"), [id(4)]: comida(4, "Leite de coco"), [id(5)]: comida(5, "Couve-flor, cozida"), [id(6)]: comida(6, "Vitamina da casa", ["Leite, integral"]) };
  const plano = (itens: number[], texto = "") => Conteudo.parse({ refeicoes: [{ id: "r1", nome: "Almoço", hora: "12:00", opcoes: [{ id: "o1", nome: "", texto, observacao: "", foto: null, itens: itens.map((n) => ({ chave: `c${n}`, tipo: "alimento", id: id(n), gramas: 100, medida: "", subs: [] })) }] }] });
  const achados = (remedio: string, itens: number[], texto = "") => interacoesDoPlano([lerRemedio(remedio)], plano(itens, texto), d).map((x) => x.alimento);
  it("reconhece genérico e marca, com dose junto", () => {
    expect(lerRemedio("Puran T4 50 mcg")).toEqual({ id: "levotiroxina", nome: "Puran T4 50 mcg" }); expect(lerRemedio("Marevan").id).toBe("varfarina"); expect(conhecido(lerRemedio("Remédio inventado"))).toBe(false);
  });
  it("avisa só o que a fonte cita", () => {
    expect(achados("Sinvastatina", [1, 2, 3])).toEqual(["Suco de toranja"]); expect(achados("Varfarina", [1, 2, 3, 5]).sort()).toEqual(["Couve, manteiga, refogada", "Suco de toranja"]);
    expect(achados("Espironolactona", [3, 1])).toEqual(["Banana, prata, crua"]); expect(achados("Ciprofloxacino", [4, 6])).toEqual(["Vitamina da casa"]);
    expect(achados("Metformina", [], "Um copo de vinho no jantar")).toEqual(["texto da refeição"]); expect(achados("Metformina", [], "Cerveja sem álcool, se quiser")).toEqual([]); expect(achados("Metronidazol", [], "Evite álcool")).toEqual([]);
    expect(achados("Remédio inventado", [1, 2, 3])).toEqual([]);
  });
  it("toda regra tem fonte e texto que não manda parar o remédio", () => {
    for (const r of Object.values(REMEDIOS)) { expect(r.regras.length + (r.geral?.length ?? 0)).toBeGreaterThan(0);
      for (const [t, f] of [...r.regras.map((x) => [x.texto, x.fonte] as const), ...(r.geral ?? [])]) { expect(FONTES[f][1]).toMatch(/^https:\/\/www\.(nhs\.uk|fda\.gov)\//); expect(t).not.toMatch(/suspend|pare de tomar|troque o remédio/i); } }
    expect(orientacoesDe([lerRemedio("levotiroxina")])).toHaveLength(2);
  });
  it("item novo no plano volta a avisar", () => { const a = interacoesDoPlano([lerRemedio("varfarina")], plano([2]), d), b = interacoesDoPlano([lerRemedio("varfarina")], plano([2, 1]), d), ja = new Set(a.map((x) => x.chave)); expect(b.filter((x) => !ja.has(x.chave)).map((x) => x.alimento)).toEqual(["Suco de toranja"]); });
});
describe("mensagens novas", () => {
  it("levam nome, link e assinatura", () => { const v = lerVoz({ assinatura: "Nutri" }); expect(parabens("Ana", v)).toContain("Ana"); const t = opiniao("Ana", "programa", "https://x/opiniao#c", v); expect(t).toContain("https://x/opiniao#c"); expect(t).toContain("acompanhamento"); expect(t.endsWith("Nutri")).toBe(true); });
});
