import "server-only";
import { Aviso } from "./acao";

/** Ponto único da transcrição. Soniox tem preferência; sem ele, usa o Groq. */
export const transcricaoLigada = () => (process.env.SONIOX_API_KEY ? "Soniox" : process.env.GROQ_API_KEY ? "Groq" : null);
export type Ouvido = { texto: string; modelo: string; porHora: number };
const FIM: Record<string, string> = { "audio/webm": "webm", "audio/mp4": "m4a", "audio/ogg": "ogg", "audio/mpeg": "mp3", "audio/wav": "wav" };
const FORA = "O serviço de transcrição não respondeu. Tente de novo.";

export async function ouvir(som: Uint8Array, mime: string): Promise<Ouvido> {
  const fim = FIM[mime], servico = transcricaoLigada();
  if (!fim) throw new Aviso("Este formato de áudio não pode ser transcrito.");
  // O nome do arquivo não leva nada do paciente.
  const f = new FormData();
  f.set("file", new Blob([som as BlobPart], { type: mime }), `consulta.${fim}`);
  const r = servico === "Soniox" ? { texto: await soniox(f), modelo: `soniox ${MODELO_SONIOX}`, porHora: 0.1 } : { texto: await groq(f, som.length), modelo: "groq whisper-large-v3", porHora: 0 };
  if (!r.texto.trim()) throw new Aviso("Nenhuma fala foi reconhecida neste áudio.");
  return { ...r, texto: r.texto.trim().slice(0, 400_000) };
}

// ---------------------------------------------------------------- Soniox
const MODELO_SONIOX = "stt-async-v6";
type Pedaco = { text: string; speaker?: string | null };
/** Junta os pedaços em falas, uma por linha. O serviço numera as vozes, mas não sabe quem é quem. */
export function emFalas(pedacos: Pedaco[]) {
  const l: { quem: string; texto: string }[] = [];
  for (const p of pedacos) { const quem = p.speaker ?? "", u = l.at(-1); if (u && u.quem === quem) u.texto += p.text; else l.push({ quem, texto: p.text }); }
  return l.map((x) => ({ ...x, texto: x.texto.trim() })).filter((x) => x.texto).map((x) => (x.quem ? `Voz ${x.quem}: ${x.texto}` : x.texto)).join("\n");
}
async function chamar(caminho: string, o: RequestInit = {}, limite = 60_000): Promise<Record<string, unknown>> {
  let r: Response;
  try { r = await fetch(`https://api.soniox.com/v1${caminho}`, { ...o, headers: { ...o.headers, authorization: `Bearer ${process.env.SONIOX_API_KEY}` }, signal: AbortSignal.timeout(limite), cache: "no-store" }); }
  catch { throw new Aviso(FORA); }
  if (!r.ok) {
    console.error("falha na transcrição", r.status);
    throw new Aviso(r.status === 401 ? "A chave do Soniox não foi aceita. Confira a configuração." : r.status === 402 ? "A conta do Soniox está sem saldo para a API ou chegou ao limite do mês." : r.status === 429 ? "O Soniox está com muitos pedidos agora. Tente em alguns minutos." : r.status === 400 ? "O Soniox não aceitou este áudio. Ele pode ter mais de 5 horas ou estar danificado." : "A transcrição falhou. Tente de novo.");
  }
  return ((await r.json().catch(() => null)) ?? {}) as Record<string, unknown>;
}
async function soniox(f: FormData) {
  const apagar = (c: string) => chamar(c, { method: "DELETE" }).catch(() => console.error("não apagou no Soniox; sai sozinho em 30 dias"));
  const prazo = Date.now() + 260_000, arquivo = String((await chamar("/files", { method: "POST", body: f }, 120_000)).id);
  let pedido = "";
  try {
    pedido = String((await chamar("/transcriptions", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ model: MODELO_SONIOX, file_id: arquivo, language_hints: ["pt"], enable_speaker_diarization: true, context: { general: [{ key: "assunto", value: "consulta de nutrição" }] } }) })).id);
    for (let falhas = 0; ; ) {
      // Um tropeço de rede na espera não joga fora uma transcrição em andamento.
      const s = await chamar(`/transcriptions/${pedido}`, {}, 15_000).then((x) => { falhas = 0; return x.status; }, (e) => { if (++falhas > 3) throw e; return ""; });
      if (s === "completed") break;
      if (s === "error") throw new Aviso("O Soniox não conseguiu transcrever este áudio.");
      if (Date.now() > prazo) throw new Aviso("A transcrição demorou demais. Tente de novo ou cole o texto.");
      await new Promise((ok) => setTimeout(ok, 2000));
    }
    return emFalas(((await chamar(`/transcriptions/${pedido}/transcript`)).tokens ?? []) as Pedaco[]);
  } finally {
    // Áudio e texto não ficam lá, nem quando algo falha.
    if (pedido) await apagar(`/transcriptions/${pedido}`);
    await apagar(`/files/${arquivo}`);
  }
}

// ---------------------------------------------------------------- Groq
async function groq(f: FormData, tamanho: number) {
  if (tamanho > 25 * 1024 * 1024) throw new Aviso("O áudio passa de 25 MB, o limite do plano gratuito do Groq. Cole o texto à mão.");
  f.set("model", "whisper-large-v3"); f.set("language", "pt"); f.set("temperature", "0"); f.set("response_format", "json");
  let r: Response;
  try { r = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", { method: "POST", headers: { authorization: `Bearer ${process.env.GROQ_API_KEY}` }, body: f, signal: AbortSignal.timeout(280_000), cache: "no-store" }); }
  catch { throw new Aviso(FORA); }
  if (!r.ok) {
    console.error("falha na transcrição", r.status);
    throw new Aviso(r.status === 429 ? "O limite gratuito do Groq acabou por agora. Ele conta minutos de áudio por hora e por dia. Tente mais tarde ou cole o texto." : r.status === 401 ? "A chave do Groq não foi aceita. Confira a configuração." : r.status === 413 ? "O áudio é grande demais para o plano gratuito do Groq." : "A transcrição falhou. Tente de novo.");
  }
  const texto = ((await r.json().catch(() => null)) as { text?: unknown } | null)?.text;
  return typeof texto === "string" ? texto : "";
}
