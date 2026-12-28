import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ unstable_rethrow: () => {} }));
let demonstracao = false;
vi.mock("@/servidor/contexto", () => ({ dados: (f: (tx: unknown, q: unknown) => unknown) => f({ query: async (sql: string) => ({ rows: [/demonstracao/.test(sql) ? { d: demonstracao } : /consentiu/.test(sql) ? { ok: true } : { gasto: "0", limite: null }] }) }, { funcao: "nutricionista", consultorioId: "c", usuarioId: "u" }) }));
import { pedir } from "@/servidor/ia";
import { correr } from "@/servidor/gemini";
const responde = (c: unknown, status = 200) => { const m = vi.fn(async (_u: string, _o: RequestInit) => new Response(JSON.stringify(c), { status })); vi.stubGlobal("fetch", m); return m; };
const bom = (texto: string, finishReason = "STOP") => ({ candidates: [{ content: { parts: [{ text: "pensando", thought: true }, { text: texto }] }, finishReason }], usageMetadata: { promptTokenCount: 5, candidatesTokenCount: 2 } });
const p = { funcao: "teste", paciente: "p", sistema: "S", falas: [{ role: "user" as const, content: [{ type: "document" as const, source: { type: "base64" as const, media_type: "application/pdf" as const, data: "QQ==" } }, { type: "text" as const, text: "Leia" }] }, { role: "assistant" as const, content: "ok" }], esquema: z.object({ a: z.string() }), simulado: () => ({ a: "simulado" }) };
describe("Gemini no piloto", () => {
  const ligar = () => { vi.stubEnv("ANTHROPIC_API_KEY", ""); vi.stubEnv("GEMINI_API_KEY", "chave-teste"); };
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); demonstracao = false; });
  it("recusa paciente real antes de enviar qualquer coisa", async () => {
    ligar(); const m = responde(bom('{"a":"x"}'));
    await expect(pedir(p)).rejects.toThrow(/demonstração/); expect(m).not.toHaveBeenCalled();
  });
  it("com paciente de demonstração, envia no formato certo e sem a chave no endereço", async () => {
    ligar(); demonstracao = true; const m = responde(bom('{"a":"x"}'));
    expect(await pedir(p)).toEqual({ valor: { a: "x" }, simulado: false });
    const [url, o] = m.mock.calls[0]!, b = JSON.parse(o.body as string);
    expect(url).not.toContain("chave-teste");
    expect(b.contents[0].parts).toEqual([{ inlineData: { mimeType: "application/pdf", data: "QQ==" } }, { text: "Leia" }]);
    expect(b.contents[1].role).toBe("model"); expect(b.generationConfig.responseJsonSchema.properties).toHaveProperty("a");
  });
  it("explica recusa, corte, limite e resposta torta", async () => {
    ligar(); demonstracao = true;
    responde(bom("", "SAFETY")); await expect(pedir(p)).rejects.toThrow(/recusou/);
    responde({ promptFeedback: { blockReason: "OTHER" } }); await expect(pedir(p)).rejects.toThrow(/recusou/);
    responde(bom("{", "MAX_TOKENS")); await expect(pedir(p)).rejects.toThrow(/não terminou/);
    responde({}, 429); await expect(pedir(p)).rejects.toThrow(/limite gratuito/);
    responde(bom('{"b":1}')); await expect(pedir(p)).rejects.toThrow(/incompleta/);
  });
  it("sem chave, continua no modo de teste", async () => { vi.stubEnv("ANTHROPIC_API_KEY", ""); vi.stubEnv("GEMINI_API_KEY", ""); expect(await pedir(p)).toEqual({ valor: { a: "simulado" }, simulado: true }); });
  it("modelo sobrecarregado passa para o seguinte", async () => {
    ligar(); demonstracao = true;
    const m = vi.fn(async (u: string, _o: RequestInit) => u.includes("3.8") ? new Response("{}", { status: 503 }) : new Response(JSON.stringify(bom('{"a":"x"}'))));
    vi.stubGlobal("fetch", m);
    expect(await pedir(p)).toEqual({ valor: { a: "x" }, simulado: false }); expect(m).toHaveBeenCalledTimes(2);
  });
  it("todos lotados: tenta mais uma volta e depois explica", async () => {
    ligar(); demonstracao = true;
    const m = responde({}, 503); await expect(pedir(p)).rejects.toThrow(/lotados/); expect(m).toHaveBeenCalledTimes(6);
    let n = 0; vi.stubGlobal("fetch", async () => ++n < 5 ? new Response("{}", { status: 503 }) : new Response(JSON.stringify(bom('{"a":"x"}'))));
    expect((await pedir(p)).valor).toEqual({ a: "x" });
  });
  it("modelo mudo não segura a tela: o seguinte entra na corrida e o primeiro é cancelado", async () => {
    let cancelado = false;
    const r = await correr(["mudo", "vivo"], (m, sinal) => m === "vivo" ? Promise.resolve(new Response("{}")) : new Promise((_, erro) => sinal.addEventListener("abort", () => { cancelado = true; erro(new Error("x")); })), 20);
    expect(r.usado).toBe("vivo"); expect(r.r?.ok).toBe(true); expect(cancelado).toBe(true);
    const n = await correr(["a", "b"], () => Promise.reject(new Error("rede")), 20); expect(n.r).toBeUndefined();
  });
});
