import { describe, expect, it } from "vitest";
import { citados, semNome } from "@/nucleo/citado";
const l = [{ id: "k", nome: "Karol Paciente Fictícia" }, { id: "b1", nome: "Bruno Demonstração" }, { id: "b2", nome: "Bruno Exemplo da Silva" }, { id: "c", nome: "Clara Nunes" }, { id: "m", nome: "Maria Aparecida Souza", como_chamar: "Cida" }];
const ids = (t: string) => citados(t, l).map((p) => p.id);
describe("assistente acha a ficha pelo nome", () => {
  it("aceita minúscula, falta de acento, apelido e grafia parecida", () => {
    expect(ids("me traz tudo da paciente karol")).toEqual(["k"]);
    expect(ids("resuma os exames da Carol")).toEqual(["k"]);
    expect(ids("como está a cida?")).toEqual(["m"]);
  });
  it("devolve todos quando o nome é de mais de uma pessoa, e um só com o sobrenome", () => {
    expect(ids("e o bruno?")).toEqual(["b1", "b2"]);
    expect(ids("e o bruno silva?")).toEqual(["b2"]);
  });
  it("palavra comum não vira paciente", () => {
    expect(ids("quanto de proteína tem a clara de ovo?")).toEqual([]);
    expect(ids("Clara de ovo faz mal?")).toEqual([]);
    expect(ids("o que mudou com a Clara?")).toEqual(["c"]);
    expect(ids("abra a ficha da clara")).toEqual(["c"]);
  });
  it("o nome não sai no texto que vai para a IA", () => {
    expect(semNome("me traz tudo da paciente karol", l[0]!)).toBe("me traz tudo da [paciente]");
    expect(semNome("O Bruno Exemplo da Silva comeu? E o Bruno dormiu?", l[2]!)).toBe("O [paciente] comeu? E o [paciente] dormiu?");
    expect(semNome("A Clara comeu clara de ovo", l[3]!)).toBe("A [paciente] comeu clara de ovo");
  });
  it("sem nome, ou só com sobrenome, não escolhe ninguém", () => {
    expect(ids("ideias de lanche com proteína")).toEqual([]);
    expect(ids("silva")).toEqual([]);
  });
});
