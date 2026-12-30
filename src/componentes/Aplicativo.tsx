"use client";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
/** Liga o modo aplicativo. Do consultório ele só guarda a página de "sem conexão", nunca dados de paciente. O espaço do paciente guarda o plano dele, em SemInternet. */
export function Aplicativo() {
  useEffect(() => { if (process.env.NODE_ENV === "production") navigator.serviceWorker?.register("/sw.js").catch(() => undefined); }, []);
  return <Suspense><Andamento /></Suspense>;
}
/** Faixa fina no topo enquanto a próxima tela carrega, para o toque ter resposta na hora. */
function Andamento() {
  const onde = `${usePathname()}?${useSearchParams()}`, [indo, setIndo] = useState<string | null>(null);
  useEffect(() => {
    const clique = (e: MouseEvent) => {
      const a = (e.target as Element).closest?.("a");
      if (!a?.href || e.button || e.metaKey || e.ctrlKey || e.shiftKey || a.target || a.hasAttribute("download")) return;
      const u = new URL(a.href, location.href);
      if (u.origin === location.origin && !u.pathname.startsWith("/api/") && u.pathname + u.search !== location.pathname + location.search) setIndo(`${location.pathname}?${new URLSearchParams(location.search)}`);
    };
    document.addEventListener("click", clique, true);
    return () => document.removeEventListener("click", clique, true);
  }, []);
  useEffect(() => { if (!indo) return; const t = setTimeout(() => setIndo(null), 10_000); return () => clearTimeout(t); }, [indo]);
  // A tela que sai esmaece enquanto a próxima não chega.
  useEffect(() => { const r = document.documentElement; if (indo === onde) r.dataset.indo = "sim"; return () => { delete r.dataset.indo; }; }, [indo, onde]);
  return indo === onde ? <div className="andamento" aria-hidden /> : null;
}
