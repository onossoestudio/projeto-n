"use client";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
/** Linha no topo enquanto a próxima tela carrega. Só aparece se demorar: tela de espera inteira segura o conteúdo por 300 ms mesmo quando ele já chegou. */
export function Andamento() {
  const rota = `${usePathname()}?${useSearchParams()}`, [saiuDe, setSaiuDe] = useState<string | null>(null);
  useEffect(() => {
    let fim: ReturnType<typeof setTimeout>;
    const clicou = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      // Só links que o próprio app assumiu: nova aba, arquivo e site de fora ficam de fora.
      if (!a || !e.defaultPrevented || a.target || a.origin !== location.origin || a.pathname + a.search === location.pathname + location.search) return;
      setSaiuDe(rota); clearTimeout(fim); fim = setTimeout(() => setSaiuDe(null), 15000);
    };
    document.addEventListener("click", clicou);
    return () => { document.removeEventListener("click", clicou); clearTimeout(fim); };
  }, [rota]);
  return saiuDe === rota ? <div className="andamento" role="progressbar" aria-label="Abrindo a tela" /> : null;
}
