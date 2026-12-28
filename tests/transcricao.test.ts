import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ unstable_rethrow: () => {} }));
import { emFalas, ouvir, transcricaoLigada } from "@/servidor/transcricao";
const som = new Uint8Array([1]), json = (c: unknown, status = 200) => new Response(c === null ? null : JSON.stringify(c), { status });
const responde = (f: (url: string, o: RequestInit) => Response) => { const m = vi.fn(async (u: string, o: RequestInit) => f(u, o)); vi.stubGlobal("fetch", m); return m; };
beforeEach(() => { vi.stubEnv("SONIOX_API_KEY", ""); vi.stubEnv("GROQ_API_KEY", ""); });
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe("Soniox", () => {
  const servico = (extra: Partial<Record<string, () => Response>> = {}) => responde((u, o) => {
    const k = `${o.method ?? "GET"} ${new URL(u).pathname}`;
    const normal: Record<string, () => Response> = { "POST /v1/files": () => json({ id: "arq" }, 201), "POST /v1/transcriptions": () => json({ id: "ped", status: "queued" }, 201), "GET /v1/transcriptions/ped": () => json({ status: "completed" }),
      "GET /v1/transcriptions/ped/transcript": () => json({ tokens: [{ text: "Bom", speaker: "1" }, { text: " dia.", speaker: "1" }, { text: " Oi.", speaker: "2" }] }) };
    return extra[k]?.() ?? normal[k]?.() ?? json(null, 204);
  });
  const feitos = (m: ReturnType<typeof servico>) => m.mock.calls.map(([u, o]) => `${o.method ?? "GET"} ${new URL(u).pathname}`);
  beforeEach(() => vi.stubEnv("SONIOX_API_KEY", "teste"));
  it("tem preferência, separa as vozes e apaga tudo no fim", async () => {
    vi.stubEnv("GROQ_API_KEY", "teste"); expect(transcricaoLigada()).toBe("Soniox");
    const m = servico(), r = await ouvir(som, "audio/webm");
    expect(r).toEqual({ texto: "Voz 1: Bom dia.\nVoz 2: Oi.", modelo: "soniox stt-async-v6", porHora: 0.1 });
    expect(feitos(m).slice(-2)).toEqual(["DELETE /v1/transcriptions/ped", "DELETE /v1/files/arq"]);
    expect(((m.mock.calls[0]![1].body as FormData).get("file") as File).name).toBe("consulta.webm");
    expect(JSON.parse(m.mock.calls[1]![1].body as string)).toMatchObject({ model: "stt-async-v6", file_id: "arq", language_hints: ["pt"], enable_speaker_diarization: true });
  });
  it("apaga o áudio também quando falha", async () => {
    let m = servico({ "POST /v1/transcriptions": () => json({}, 402) });
    await expect(ouvir(som, "audio/mp4")).rejects.toThrow(/sem saldo/); expect(feitos(m).at(-1)).toBe("DELETE /v1/files/arq");
    m = servico({ "GET /v1/transcriptions/ped": () => json({ status: "error" }) });
    await expect(ouvir(som, "audio/mp4")).rejects.toThrow(/não conseguiu/); expect(feitos(m)).toContain("DELETE /v1/transcriptions/ped");
  });
  it("não conseguir apagar não perde a transcrição", async () => { servico({ "DELETE /v1/files/arq": () => json({}, 500) }); expect((await ouvir(som, "audio/webm")).texto).toMatch(/Bom dia/); });
  it("junta falas sem número", () => expect(emFalas([{ text: "Só " }, { text: "eu." }])).toBe("Só eu."));
});
describe("Groq", () => {
  beforeEach(() => vi.stubEnv("GROQ_API_KEY", "teste"));
  it("manda só o áudio e devolve o texto", async () => {
    const f = responde(() => json({ text: " Bom dia. " }));
    expect((await ouvir(som, "audio/webm")).texto).toBe("Bom dia.");
    expect([...(f.mock.calls[0]![1].body as FormData).keys()].sort()).toEqual(["file", "language", "model", "response_format", "temperature"]);
  });
  it("explica limite, chave, tamanho e formato", async () => {
    responde(() => json({}, 429)); await expect(ouvir(som, "audio/mp4")).rejects.toThrow(/limite gratuito/);
    responde(() => json({}, 401)); await expect(ouvir(som, "audio/mp4")).rejects.toThrow(/chave/);
    responde(() => json({ text: "" })); await expect(ouvir(som, "audio/mp4")).rejects.toThrow(/Nenhuma fala/);
    const f = responde(() => json({ text: "x" }));
    await expect(ouvir(new Uint8Array(25 * 1024 * 1024 + 1), "audio/webm")).rejects.toThrow(/25 MB/);
    await expect(ouvir(som, "application/pdf")).rejects.toThrow(/formato/); expect(f).not.toHaveBeenCalled();
  });
});
