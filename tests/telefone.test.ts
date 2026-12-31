import { describe, expect, it } from "vitest";
import { digitarTelefone, erroTelefone, pareceTelefone, telefone, telefoneBR } from "@/nucleo/telefone";
/** Digita número por número, com o campo se arrumando a cada tecla. */
const teclar = (t: string) => [...t].reduce((v, c) => digitarTelefone(v + c), "");
describe("telefone", () => {
  it("celular ganha o 9 na frente, e só uma vez", () => {
    expect([teclar("5181234567"), teclar("51981234567"), teclar("51991234567")]).toEqual(["(51) 98123-4567", "(51) 98123-4567", "(51) 99123-4567"]);
    expect([digitarTelefone("(51) 9123-4567", true), telefone("51 9123-4567")]).toEqual(["(51) 99123-4567", "5551991234567"]);
  });
  it("fixo fica com oito números, sem o 9", () => {
    expect([teclar("5132221234"), teclar("51322212345678")]).toEqual(["(51) 3222-1234", "(51) 3222-1234"]);
    expect(erroTelefone(telefone("(51) 3222-1234"))).toBe("");
  });
  it("aceita colar com país, zero na frente e símbolos, e ignora letra", () => {
    for (const t of ["+55 (51) 98123-4567", "5551981234567", "051 98123.4567", "tel: 51981234567", "00555181234567"]) expect(digitarTelefone(t, true), t).toBe("(51) 98123-4567");
    expect(teclar("+5551981234567")).toBe("(51) 98123-4567"); expect(teclar("5551981234567")).toBe("(51) 98123-4567");
    expect(teclar("5532221234")).toBe("(55) 3222-1234");
  });
  it("deixa apagar até o fim", () => {
    let v = "(51) 98123-4567", n = 0;
    while (v && n++ < 30) v = digitarTelefone(v.slice(0, -1));
    expect([v, n < 30]).toEqual(["", true]);
    expect(digitarTelefone("(51) 9923-4567")).toBe("(51) 99234-567");
  });
  it("explica o que falta", () => {
    expect(["", "51", "(51) 9812", "(51) 3222", "(20) 98123-4567", "(51) 91234-567"].map((t) => erroTelefone(telefone(t)).split(".")[0])).toEqual(["", "Telefone incompleto", "Celular incompleto", "Telefone fixo incompleto", "O DDD 20 não existe", "Celular incompleto"]);
  });
  it("número de outro país vale com + e volta igual", () => {
    expect([digitarTelefone("+351 912 345 678"), telefone("+351912345678"), telefoneBR("351912345678"), erroTelefone("351912345678")]).toEqual(["+351912345678", "351912345678", "+351912345678", ""]);
    for (const n of ["5551981234567", "555132221234", "351912345678"]) expect(telefone(telefoneBR(n))).toBe(n);
  });
  it("reconhece quando o contato é um número", () => expect(["51 98123", "ana@x.test", "@nutri", "51 9 ou e-mail", "()"].map(pareceTelefone)).toEqual([true, false, false, false, false]));
});
