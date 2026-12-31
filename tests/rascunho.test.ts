import { beforeEach, describe, expect, it } from "vitest";
import { apagar, encostar, esquecerTudo, gravarJa, guardar, ler, ligarCofre } from "../src/nucleo/rascunho";
import { chaveDoRascunho } from "../src/nucleo/segredo";
import { marcarVistos, naoVistos } from "../src/nucleo/sino";
import { paraLink } from "../src/nucleo/lugares";
const m = new Map<string, string>();
const guarda = new Proxy({ getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }, { ownKeys: () => [...m.keys()], getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }) });
Object.defineProperty(globalThis, "localStorage", { value: guarda, configurable: true });
const segredo = "segredo-de-teste-com-mais-de-trinta-e-dois", ana = chaveDoRascunho(segredo, "ana"), eva = chaveDoRascunho(segredo, "eva");
const novo = (valor: unknown) => () => ({ valor, caminho: "/pacientes", titulo: "Novo paciente", ponto: null }), espera = (ms = 40) => new Promise((ok) => setTimeout(ok, ms));
beforeEach(async () => { m.clear(); await ligarCofre(ana.dono, ana.chave); });
describe("rascunho no aparelho", () => {
  it("volta igual, e nada fica legível no navegador", async () => {
    guardar("f", novo({ nome: "Maria Exemplo" })); gravarJa(); await espera();
    expect((await ler("f"))!.valor).toEqual({ nome: "Maria Exemplo" }); expect((await ler("f"))!.aberto).toBe(true);
    expect(JSON.stringify([...m])).not.toMatch(/Maria|pacientes|ana/);
  });
  it("outra pessoa no mesmo computador não lê, nem copiando o texto para o lugar dela", async () => {
    guardar("f", novo("segredo")); gravarJa(); await espera(); const [k, v] = [...m][0]!;
    await ligarCofre(eva.dono, eva.chave); expect(await ler("f")).toBeNull();
    m.set(k.replace(ana.dono, eva.dono), v); expect(await ler("f")).toBeNull();
  });
  it("fechar guarda sem reabrir; salvar apaga até o que estava sendo gravado", async () => {
    guardar("f", novo("x")); encostar("f"); await espera(); expect((await ler("f"))!.aberto).toBe(false);
    guardar("f", novo("y")); gravarJa(); apagar("f"); await espera(); expect(m.size).toBe(0);
  });
  it("some no prazo e ao sair da conta", async () => {
    guardar("f", novo("x")); gravarJa(); await espera(); const [k, v] = [...m][0]!;
    m.set(k, v.replace(/^\d+/, "1")); await ligarCofre(ana.dono, ana.chave); expect(m.size).toBe(0);
    guardar("g", novo("x")); gravarJa(); await espera(); m.set("tema", "escuro"); esquecerTudo(); expect([...m.keys()]).toEqual(["tema"]);
  });
  it("campo que voltou ao que era não deixa rascunho", async () => { guardar("f", novo("x")); gravarJa(); await espera(); guardar("f", () => null); gravarJa(); await espera(); expect(m.size).toBe(0); });
});
describe("sino", () => {
  const l = [{ href: "/gestao/cobrancas", texto: "3 cobranças para enviar" }, { href: "/pacientes/1/planos/2", texto: "Plano para revisar" }];
  it("o clique zera, e o número volta só com novidade", () => {
    expect(naoVistos("ana", l, undefined)).toBe(2); const v = marcarVistos("ana", l); expect(naoVistos("ana", l, v)).toBe(0);
    expect(naoVistos("ana", [{ ...l[0]!, texto: "2 cobranças para enviar" }], v)).toBe(0); expect(naoVistos("ana", [{ ...l[0]!, texto: "4 cobranças para enviar" }], v)).toBe(1);
    expect(naoVistos("eva", l, v)).toBe(2); expect(v).not.toContain("pacientes"); expect(naoVistos("ana", l, "lixo..-")).toBe(2);
  });
  it("de um para vários da mesma lista", () => { const v = marcarVistos("ana", [{ href: "/gestao/cobrancas", texto: "1 cobrança para enviar" }]); expect(naoVistos("ana", [{ href: "/gestao/cobrancas", texto: "1 cobrança para enviar" }], v)).toBe(0); expect(naoVistos("ana", l, v)).toBe(2); });
});
it("nome vira link", () => expect([paraLink("Mireli Kayser"), paraLink("  Dra. Ação & Cia"), paraLink("ana ")]).toEqual(["mireli-kayser", "dra-acao-cia", "ana-"]));
