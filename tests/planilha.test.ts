import { describe, expect, it } from "vitest";
import { dataBR, dataISO, dataValida, hora, pacientesDoCSV, somarDias, telefone, telefoneBR } from "../src/comum";

describe("importação de planilha", () => {
  it("aceita ponto e vírgula, vírgula, aspas, acentos e marca de início do Excel", () => {
    const a = pacientesDoCSV('\uFEFFNome;Telefone;E-mail;Nascimento\r\n"Souza; Ana";(51) 90000-0001;ANA@x.test;25/03/1990\r\n\r\n');
    expect(a).toEqual({ problemas: [], validas: [{ nome: "Souza; Ana", telefone: "5551900000001", email: "ana@x.test", nascimento: "1990-03-25" }] });
    expect(pacientesDoCSV('nome completo,celular\n"Lia ""Lili"" Reis",\n').validas[0]!.nome).toBe('Lia "Lili" Reis');
  });
  it("aponta a linha de cada problema", () => {
    const { problemas } = pacientesDoCSV("Nome;E-mail;Nascimento\nAna;ruim;\nBia;;31/02/1990\n;x@x.test;\nCaio;;01/01/2999\n");
    expect(problemas.map((p) => p.split(":")[0])).toEqual(["Linha 2", "Linha 3", "Linha 4", "Linha 5"]);
  });
  it("recusa arquivo sem a coluna Nome e arquivo vazio", () => {
    expect(pacientesDoCSV("Pessoa\nAna").problemas).toHaveLength(1);
    expect(pacientesDoCSV("").problemas).toHaveLength(1);
  });
});
describe("datas e telefone", () => {
  it("usa o horário de São Paulo", () => {
    expect(dataISO(new Date("2027-01-01T02:30:00Z"))).toBe("2026-12-31");
    expect(hora(new Date("2027-01-01T02:30:00Z"))).toBe("23:30");
  });
  it("valida e soma dias", () => {
    expect(dataValida("2027-02-29")).toBe(false);
    expect(dataValida("2028-02-29")).toBe(true);
    expect(somarDias("2026-12-31", 1)).toBe("2027-01-01");
    expect(dataBR("2027-01-05")).toBe("05/01/2027");
  });
  it("guarda telefone com código do país", () => expect(telefoneBR(telefone("(51) 90000-0001"))).toBe("(51) 90000-0001"));
});
