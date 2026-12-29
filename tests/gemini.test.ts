import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ unstable_rethrow: () => {} }));
let demonstracao = false, escolhido: { motor: string; cifrada: string | null } | undefined;
vi.mock("@/servidor/contexto", () => ({ dados: (f: (tx: unknown, q: unknown) => unknown) => f({ query: async (sql: string) => ({ rows: [/motor_em_uso/.test(sql) ? escolhido : /demonstracao/.test(sql) ? { d: demonstracao } : /consentiu/.test(sql) ? { ok: true } : { gasto: "0", limite: null }] }) }, { funcao: "nutricionista", consultorioId: "c", usuarioId: "u" }) }));
import { pedir } from "@/servidor/ia";
import { correr } from "@/servidor/gemini";
import { abrirSegredo, guardarSegredo } from "@/nucleo/segredo";
import { lugarDaChave } from "@/servidor/ia";
const responde = (c: unknown, status = 200) => { const m = vi.fn(async (_u: string, _o: RequestInit) => new Response(JSON.stringify(c), { status })); vi.stubGlobal("fetch", m); return m; };
const bom = (texto: string, finishReason = "STOP") => ({ candidates: [{ content: { parts: [{ text: "pensando", thought: true }, { text: texto }] }, finishReason }], usageMetadata: { promptTokenCount: 5, candidatesTokenCount: 2 } });
const p = { funcao: "teste", paciente: "p", sistema: "S", falas: [{ role: "user" as const, content: [{ type: "document" as const, source: { type: "base64" as const, media_type: "application/pdf" as const, data: "QQ==" } }, { type: "text" as const, text: "Leia" }] }, { role: "assistant" as const, content: "ok" }], esquema: z.object({ a: z.string() }), simulado: () => ({ a: "simulado" }) };
describe("Gemini no piloto", () => {
  const ligar = () => { vi.stubEnv("ANTHROPIC_API_KEY", ""); vi.stubEnv("GEMINI_API_KEY", "chave-teste"); };
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); demonstracao = false; escolhido = undefined; });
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

const SEGREDO = "s".repeat(40);
describe("IA escolhida pelo consultório", () => {
  const escolher = (motor: "GPT" | "Claude" | "Gemini", dono = "c") => { vi.stubEnv("BETTER_AUTH_SECRET", SEGREDO); vi.stubEnv("ANTHROPIC_API_KEY", ""); vi.stubEnv("GEMINI_API_KEY", "do-app"); escolhido = { motor, cifrada: guardarSegredo(SEGREDO, lugarDaChave(dono, motor), "sk-chave-da-nutri") }; };
  const gpt = (o: object = {}) => ({ status: "completed", model: "gpt-6.2-sol", output: [{ type: "reasoning" }, { type: "message", content: [{ type: "output_text", text: '{"a":"x"}' }] }], usage: { input_tokens: 5, output_tokens: 2 }, ...o });
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); demonstracao = false; escolhido = undefined; });
  it("cifra muda a cada vez e só abre no mesmo consultório, na mesma IA e com o mesmo segredo", () => {
    const a = guardarSegredo(SEGREDO, "c:GPT", "sk-x"), b = guardarSegredo(SEGREDO, "c:GPT", "sk-x");
    expect(a).not.toBe(b); expect(Buffer.from(a, "base64").toString("latin1")).not.toContain("sk-x"); expect(abrirSegredo(SEGREDO, "c:GPT", a)).toBe("sk-x");
    for (const [s, l] of [[SEGREDO, "d:GPT"], [SEGREDO, "c:Claude"], ["t".repeat(40), "c:GPT"]] as const) expect(() => abrirSegredo(s, l, a)).toThrow();
    expect(() => guardarSegredo("curto", "c:GPT", "x")).toThrow();
  });
  it("GPT recusa paciente real sem enviar nada", async () => { escolher("GPT"); const m = responde(gpt()); await expect(pedir(p)).rejects.toThrow(/demonstração/); expect(m).not.toHaveBeenCalled(); });
  it("GPT recebe a chave do consultório, o PDF e o formato, e não guarda a resposta", async () => {
    escolher("GPT"); demonstracao = true; const m = responde(gpt());
    expect(await pedir(p)).toEqual({ valor: { a: "x" }, simulado: false });
    const [url, o] = m.mock.calls[0]!, b = JSON.parse(o.body as string);
    expect(url).toBe("https://api.openai.com/v1/responses"); expect((o.headers as Record<string, string>).authorization).toBe("Bearer sk-chave-da-nutri"); expect(o.body).not.toContain("sk-chave");
    expect(b.store).toBe(false); expect(b.input[0].content[0]).toEqual({ type: "input_file", filename: "arquivo.pdf", file_data: "data:application/pdf;base64,QQ==" });
    expect(b.text.format).toMatchObject({ type: "json_schema", strict: true, schema: { additionalProperties: false, required: ["a"] } }); expect(b.text.format.schema).not.toHaveProperty("$schema");
  });
  it("GPT: explica recusa, corte, crédito, chave e queda", async () => {
    escolher("GPT"); demonstracao = true;
    responde(gpt({ output: [{ type: "message", content: [{ type: "refusal" }] }] })); await expect(pedir(p)).rejects.toThrow(/recusou/);
    responde(gpt({ status: "incomplete" })); await expect(pedir(p)).rejects.toThrow(/não terminou/);
    responde({ error: { code: "insufficient_quota" } }, 429); await expect(pedir(p)).rejects.toThrow(/crédito/);
    responde({}, 429); await expect(pedir(p)).rejects.toThrow(/Muitos pedidos/);
    responde({}, 401); await expect(pedir(p)).rejects.toThrow(/não foi aceita/);
    vi.stubGlobal("fetch", async () => { throw new Error("rede"); }); await expect(pedir(p)).rejects.toThrow();
  });
  it("chave de outro consultório não abre e nada sai", async () => { escolher("GPT", "outro"); demonstracao = true; const m = responde(gpt()); await expect(pedir(p)).rejects.toThrow(/não abre mais/); expect(m).not.toHaveBeenCalled(); });
  it("a escolha vence a chave do app, e sem chave utilizável volta para ela", async () => {
    escolher("Gemini"); demonstracao = true; let m = responde(bom('{"a":"x"}')); await pedir(p);
    expect((m.mock.calls[0]![1].headers as Record<string, string>)["x-goog-api-key"]).toBe("sk-chave-da-nutri");
    escolhido = { motor: "GPT", cifrada: null }; vi.stubEnv("OPENAI_API_KEY", ""); m = responde(bom('{"a":"x"}')); await pedir(p);
    expect((m.mock.calls[0]![1].headers as Record<string, string>)["x-goog-api-key"]).toBe("do-app");
  });
});
