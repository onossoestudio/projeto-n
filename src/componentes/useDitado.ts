"use client";
import { useEffect, useRef, useState } from "react";
import { useGravador } from "./useGravador";
/** Fala curta que vira texto na caixa. O som não fica guardado. */
export function useDitado(paciente: string | null, aoOuvir: (t: string) => void, aoFalhar: (t: string) => void) {
  const g = useGravador(), [indo, setIndo] = useState(false), som = useRef<MediaStream | null>(null), ultimo = useRef({ paciente, aoOuvir, aoFalhar }); ultimo.current = { paciente, aoOuvir, aoFalhar };
  const { fita, limpar } = g;
  useEffect(() => () => som.current?.getTracks().forEach((t) => t.stop()), []);
  useEffect(() => { if (g.estado === "gravando" && g.segundos >= 120) g.parar(); }, [g]);
  useEffect(() => {
    if (!fita) return;
    limpar(); setIndo(true);
    const p = ultimo.current.paciente;
    void fetch(`/api/ditado?segundos=${fita.segundos}${p ? `&paciente=${p}` : ""}`, { method: "POST", headers: { "content-type": "application/octet-stream" }, body: fita.blob })
      .then(async (r) => (await r.json()) as { texto?: string; erro?: string }).catch(() => ({ erro: "Sem conexão. Fale de novo ou escreva." }) as { texto?: string; erro?: string })
      .then((r) => { setIndo(false); if (r.texto?.trim()) ultimo.current.aoOuvir(r.texto.trim()); else ultimo.current.aoFalhar(r.erro ?? "Não deu para entender o áudio. Fale de novo ou escreva."); });
  }, [fita, limpar]);
  return { gravando: g.estado !== "parado", segundos: g.segundos, mudo: g.mudo, indo, parar: g.parar, comecar: async () => {
    try { const s = await navigator.mediaDevices.getUserMedia({ audio: true }); som.current = s; g.comecar(s, () => s.getTracks().forEach((t) => t.stop())); }
    catch { aoFalhar("O navegador não liberou o microfone. Permita o acesso ou escreva."); }
  } };
}
