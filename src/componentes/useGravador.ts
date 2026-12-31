"use client";
import { useEffect, useRef, useState } from "react";
export type Fita = { blob: Blob; segundos: number };
/** Grava só o som, em baixa taxa: uma hora ocupa cerca de 14 MB. */
export function useGravador() {
  const [estado, setEstado] = useState<"parado" | "gravando" | "pausado">("parado"), [segundos, setSegundos] = useState(0), [fita, setFita] = useState<Fita | null>(null), [mudo, setMudo] = useState(false);
  const g = useRef<MediaRecorder | null>(null), pedacos = useRef<Blob[]>([]), seg = useRef(0), escuta = useRef<{ contexto: AudioContext; medidor: AnalyserNode; calado: number } | null>(null);
  useEffect(() => {
    if (estado !== "gravando") return;
    const t = setInterval(() => {
      seg.current++; setSegundos(seg.current);
      // Microfone errado ou mudo grava uma hora de nada. Dez segundos sem som algum já avisam.
      const e = escuta.current;
      if (!e || e.contexto.state !== "running") return;
      const v = new Float32Array(e.medidor.fftSize); e.medidor.getFloatTimeDomainData(v);
      e.calado = v.some((x) => Math.abs(x) > 0.002) ? 0 : e.calado + 1; setMudo(e.calado >= 10);
    }, 1000);
    return () => clearInterval(t);
  }, [estado]);
  useEffect(() => {
    if (estado === "parado" && !fita) return;
    const segurar = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", segurar);
    return () => window.removeEventListener("beforeunload", segurar);
  }, [estado, fita]);
  // Com a tela apagada, o celular pode parar o microfone.
  useEffect(() => {
    if (estado === "parado") return;
    let luz: WakeLockSentinel | undefined, vivo = true;
    const acender = () => { if (document.visibilityState === "visible") void navigator.wakeLock?.request("screen").then((l) => { if (vivo) luz = l; else void l.release(); }).catch(() => undefined); };
    acender(); document.addEventListener("visibilitychange", acender);
    return () => { vivo = false; document.removeEventListener("visibilitychange", acender); void luz?.release().catch(() => undefined); };
  }, [estado]);
  function comecar(som: MediaStream, aoParar?: () => void, aoPedaco?: (b: Blob, segundos: number) => void) {
    const tipo = ["audio/webm;codecs=opus", "audio/mp4", "audio/webm"].find((t) => MediaRecorder.isTypeSupported(t));
    const r = new MediaRecorder(som, { ...(tipo ? { mimeType: tipo } : {}), audioBitsPerSecond: 32000 });
    pedacos.current = []; seg.current = 0; setSegundos(0); setFita(null); setMudo(false);
    try { const contexto = new AudioContext(), medidor = contexto.createAnalyser(); medidor.fftSize = 8192; contexto.createMediaStreamSource(som).connect(medidor); escuta.current = { contexto, medidor, calado: 0 }; } catch { escuta.current = null; }
    r.ondataavailable = (e) => { if (e.data.size) { pedacos.current.push(e.data); aoPedaco?.(e.data, seg.current); } };
    r.onstop = () => { setFita({ blob: new Blob(pedacos.current, { type: (r.mimeType || "audio/webm").split(";")[0] }), segundos: seg.current }); setEstado("parado"); setMudo(false); void escuta.current?.contexto.close(); escuta.current = null; aoParar?.(); };
    r.start(5000); g.current = r; setEstado("gravando");
  }
  return { estado, segundos, fita, mudo, comecar, limpar: () => setFita(null), parar: () => { if (g.current && g.current.state !== "inactive") g.current.stop(); },
    pausar: () => { if (g.current?.state === "recording") { g.current.pause(); setEstado("pausado"); } }, seguir: () => { if (g.current?.state === "paused") { g.current.resume(); setEstado("gravando"); } } };
}
export const relogio = (s: number) => [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].filter((_, i) => i || s >= 3600).map((n) => String(n).padStart(2, "0")).join(":");
export const SEM_SOM = "Nenhum som está chegando do microfone. Confira se ele está ligado e se é o certo.";
