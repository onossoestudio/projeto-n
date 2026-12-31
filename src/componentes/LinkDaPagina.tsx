"use client";
import { paraLink } from "@/nucleo/lugares";
import { useGuardado } from "./campos-guardados";
/** O final do link da página pública. Acento, espaço e maiúscula se arrumam sozinhos, e o link inteiro aparece embaixo. */
export function LinkDaPagina({ site, inicial }: { site: string; inicial: string }) {
  const [v, setV] = useGuardado("link", inicial), pronto = paraLink(v).replace(/-$/, "");
  return <label className="campo">Link da sua página<input name="endereco" required minLength={3} maxLength={59} autoCapitalize="none" autoCorrect="off" spellCheck={false} value={v} onChange={(e) => setV(paraLink(e.target.value))} onBlur={() => setV(pronto)} placeholder="seu-nome" />
    <small>É o link que você manda para as pessoas ou põe no Instagram: <b className="quebra">{site}/p/{pronto || "seu-nome"}</b></small></label>;
}
