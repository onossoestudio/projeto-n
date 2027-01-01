import { afterEach, beforeEach, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { apagarTodos } from "../src/servidor/arquivos";

const chaves = (n: number) => Array.from({ length: n }, () => crypto.randomUUID());
const resposta = (status: number, corpo: unknown = {}) => new Response(JSON.stringify(corpo), { status });
beforeEach(() => { vi.stubEnv("DEPOSITO_URL", "https://deposito.test"); vi.stubEnv("DEPOSITO_CHAVE", "teste"); vi.spyOn(console, "error").mockImplementation(() => undefined); });
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

it("uma falha não impede os outros arquivos de sair", async () => {
  const l = chaves(12), ruim = l[0]!, saiu = new Set<string>();
  vi.stubGlobal("fetch", async (u: string) => { if (u.endsWith(ruim)) throw new Error("rede"); saiu.add(u.slice(-36)); return resposta(200); });
  expect(await apagarTodos(l)).toBe(1); expect(saiu.size).toBe(11);
});
it("tenta de novo depois de um tropeço", async () => {
  let n = 0; vi.stubGlobal("fetch", async () => resposta(++n < 2 ? 503 : 200));
  expect(await apagarTodos(chaves(1))).toBe(0); expect(n).toBe(2);
});
it("arquivo que já não existe conta como apagado, acesso negado não", async () => {
  vi.stubGlobal("fetch", async () => resposta(400, { statusCode: "404" })); expect(await apagarTodos(chaves(1))).toBe(0);
  vi.stubGlobal("fetch", async () => resposta(400, { statusCode: "403" })); expect(await apagarTodos(chaves(1))).toBe(1);
});
