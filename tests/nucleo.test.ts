import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { horariosLivres, lerICS, paraICS } from "@/nucleo/agenda";
import { VAZIA, emBranco } from "@/nucleo/conduta";
import { chavePix, crc16, pixCopiaCola } from "@/nucleo/pix";
import { empacotar } from "@/nucleo/zip";

describe("Pix", () => {
  it("calcula a verificação no padrão CRC-16/CCITT-FALSE", () => expect(crc16("123456789")).toBe("29B1"));
  it("monta campos com tamanho certo, sem acento, e verificação no fim", () => {
    const t = pixCopiaCola({ chave: "123e4567-e12b-12d1-a456-426655440000", nome: "José Ávila", cidade: "São Paulo" }, 250.5);
    const campos: Record<string, string> = {};
    for (let i = 0; i < t.length; ) { const n = Number(t.slice(i + 2, i + 4)); campos[t.slice(i, i + 2)] = t.slice(i + 4, i + 4 + n); i += 4 + n; }
    expect(campos).toMatchObject({ "00": "01", "53": "986", "54": "250.50", "58": "BR", "59": "Jose Avila", "60": "Sao Paulo" });
    expect(campos["26"]).toContain("br.gov.bcb.pix");
    expect(crc16(t.slice(0, -4))).toBe(t.slice(-4));
  });
  it("reconhece os tipos de chave", () => {
    expect(chavePix("ANA@x.test")).toBe("ana@x.test");
    expect(chavePix("+55 (51) 90000-0001")).toBe("+5551900000001");
    expect(chavePix("000.000.000-00")).toBe("00000000000");
    expect(chavePix("11.222.333/0001-81")).toBe("11222333000181");
    for (const t of ["(51) 90000-0001", "51900000001", "51 90000-0001"]) expect(chavePix(t)).toBeNull();
    expect(chavePix("abc")).toBeNull();
  });
});
describe("agenda", () => {
  const agora = new Date("2027-03-01T12:00:00Z"); // segunda, 9h em São Paulo
  it("oferece só o que cabe, está livre e respeita a antecedência", () => {
    const l = horariosLivres([{ dia: 1, de: "09:00", ate: "12:30" }], 60, [{ inicio: new Date("2027-03-01T14:00Z"), fim: new Date("2027-03-01T15:00Z") }], 1, agora, 7);
    expect(l).toEqual({ "2027-03-01": ["10:00"], "2027-03-08": ["09:00", "10:00", "11:00"] });
  });
  it("lê o que ela mesma escreve", () => {
    const i = { id: "a", inicio: new Date("2027-03-02T13:00Z"), fim: new Date("2027-03-02T14:00Z"), titulo: "Consulta, com vírgula; e acento ".repeat(4), situacao: "agendada", atualizado: agora };
    const t = paraICS("Consultório", [i]);
    expect(Math.max(...t.split("\r\n").map((x) => Buffer.byteLength(x)))).toBeLessThanOrEqual(75);
    expect(lerICS(t, agora, new Date("2027-04-01T00:00Z"))).toEqual([{ uid: "a@projeto-n", inicio: i.inicio, fim: i.fim }]);
  });
  it("abre repetição semanal, respeita o fuso e ignora cancelado e livre", () => {
    const ev = (x: string) => `BEGIN:VEVENT\nUID:${x.length}\nSUMMARY:segredo\n${x}\nEND:VEVENT\n`;
    const t = "BEGIN:VCALENDAR\n" + ev("DTSTART;TZID=America/Sao_Paulo:20270302T090000\nDTEND;TZID=America/Sao_Paulo:20270302T100000\nRRULE:FREQ=WEEKLY;COUNT=3;BYDAY=TU") + ev("DTSTART:20270303T120000Z\nDTEND:20270303T130000Z\nSTATUS:CANCELLED") + ev("DTSTART;VALUE=DATE:20270304\nDTEND;VALUE=DATE:20270305\nTRANSP:TRANSPARENT");
    const l = lerICS(t, agora, new Date("2027-04-30T00:00Z"));
    expect(l.map((x) => x.inicio.toISOString())).toEqual(["2027-03-02T12:00:00.000Z", "2027-03-09T12:00:00.000Z", "2027-03-16T12:00:00.000Z"]);
    expect(JSON.stringify(l)).not.toContain("segredo");
  });
});
describe("pacote de exportação", () => {
  it("gera um zip que o sistema abre", async () => {
    const itens = async function* () { yield { nome: "dados/ação.json", bytes: new TextEncoder().encode("[1]") }; yield { nome: "b.txt", bytes: new Uint8Array(0) }; };
    const partes: Uint8Array[] = []; for await (const p of empacotar(itens())) partes.push(p);
    const pasta = mkdtempSync(join(tmpdir(), "zip-"));
    try { writeFileSync(join(pasta, "x.zip"), Buffer.concat(partes)); expect(execFileSync("unzip", ["-t", join(pasta, "x.zip")]).toString()).toContain("No errors detected"); } finally { rmSync(pasta, { recursive: true }); }
  });
});

describe("Prescrição", () => {
  it("em branco não chega ao paciente; com nome próprio ou dose, chega", () => {
    expect(emBranco("suplemento", "Suplemento", VAZIA)).toBe(true);
    expect(emBranco("meta", " ", VAZIA)).toBe(true);
    expect(emBranco("meta", "Beber dois litros de água", VAZIA)).toBe(false);
    expect(emBranco("suplemento", "Suplemento", { ...VAZIA, dose: "1 cápsula" })).toBe(false);
    expect(emBranco("orientacao", "Orientação", { ...VAZIA, texto: "Comer devagar" })).toBe(false);
  });
});

it("data fora de um ano possível não vale: o banco recusaria a semana seguinte a 9999", async () => {
  const { dataValida } = await import("../src/comum");
  for (const d of ["9999-12-31", "0000-00-00", "2026-02-31", "2200-01-01", "2026-13-45", "", null]) expect(dataValida(d), String(d)).toBe(false);
  for (const d of ["1899-12-31", "2026-12-31", "2028-02-29", "2199-12-31"]) expect(dataValida(d), d).toBe(true);
});
