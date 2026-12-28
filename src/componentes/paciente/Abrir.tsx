"use client";
import { useState, type ReactNode } from "react";
/** Busca o arquivo aqui dentro e só então abre: pelo ícone do iPhone, uma janela nova não leva a sessão junto. */
export function Abrir({ url, nome, children = "Abrir PDF", classe = "botao discreto" }: { url: string; nome: string; children?: ReactNode; classe?: string }) {
  const [indo, setIndo] = useState(false), [erro, setErro] = useState("");
  async function abrir() {
    setIndo(true); setErro("");
    try {
      const r = await fetch(url); if (!r.ok) throw new Error();
      const b = await r.blob(), ext = b.type === "application/pdf" ? "pdf" : b.type === "image/png" ? "png" : b.type === "image/webp" ? "webp" : "jpg", a = new File([b], `${nome.replace(/[/\\]/g, " ")}.${ext}`, { type: b.type });
      if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [a] })) await navigator.share({ files: [a] }).catch((e: Error) => { if (e.name !== "AbortError") throw e; });
      else { const u = URL.createObjectURL(a), l = document.createElement("a"); l.href = u; l.download = a.name; l.click(); setTimeout(() => URL.revokeObjectURL(u), 60_000); }
    } catch { setErro("Não foi possível abrir. Tente de novo."); }
    setIndo(false);
  }
  return <><button type="button" className={classe} disabled={indo} onClick={() => void abrir()}>{indo ? "Abrindo…" : children}</button>{erro && <span className="aviso erro" role="alert">{erro}</span>}</>;
}
