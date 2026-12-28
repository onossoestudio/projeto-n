export type Enviado = { id?: string; nome?: string; mime?: string; erro?: string };
const PEDACO = 4 * 1024 * 1024, SEM = "Sem conexão. Tente de novo.";
const pedir = async (u: string, o: RequestInit): Promise<Record<string, unknown> & { erro?: string }> => { const r = await fetch(u, o), j = (await r.json().catch(() => ({}))) as { erro?: string }; return r.ok ? j : { erro: j.erro ?? SEM }; };
/** Arquivo pequeno vai de uma vez. Grande vai em pedaços, e cada pedaço é tentado até três vezes. */
export async function enviarArquivo(a: File, d: { categoria: string; paciente?: string; avaliacao?: string }, andamento?: (porcento: number) => void): Promise<Enviado> {
  try {
    if (a.size <= PEDACO) {
      const f = new FormData(); f.set("arquivo", a); f.set("categoria", d.categoria);
      if (d.paciente) f.set("paciente", d.paciente); if (d.avaliacao) f.set("avaliacao", d.avaliacao);
      return await pedir("/api/arquivos", { method: "POST", body: f });
    }
    const json = (c: unknown) => pedir("/api/arquivos/partes", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(c) });
    const e = await json({ categoria: d.categoria, paciente: d.paciente ?? null, avaliacao: d.avaliacao ?? null, nome: a.name, tamanho: a.size });
    if (e.erro) return e;
    const partes = Number(e.partes), pedaco = Number(e.pedaco);
    for (let n = 0; n < partes; n++) {
      for (let vez = 1; ; vez++) {
        const r = await pedir(`/api/arquivos/partes?envio=${e.envio}&n=${n}`, { method: "PUT", headers: { "content-type": "application/octet-stream" }, body: a.slice(n * pedaco, (n + 1) * pedaco) }).catch(() => ({ erro: SEM }));
        if (!r.erro) break;
        if (vez === 3) return r;
        await new Promise((ok) => setTimeout(ok, vez * 1500));
      }
      andamento?.(Math.round(((n + 1) / partes) * 100));
    }
    return await json({ juntar: e.envio });
  } catch { return { erro: SEM }; }
}
