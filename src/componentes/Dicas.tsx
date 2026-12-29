"use client";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
const FOLGA = 8;
/** Balão com o nome do ícone, no lugar do aviso amarelo do navegador. Um só para a casca toda: lê o "title" de quem está sob o mouse ou o foco. */
export function Dicas() {
  const balao = useRef<HTMLDivElement>(null), rota = usePathname(), sumir = useRef(() => {});
  useEffect(() => sumir.current(), [rota]);
  useEffect(() => {
    const b = balao.current!;
    if (!b.showPopover) return;
    let dono: HTMLElement | null = null, texto = "", espera: ReturnType<typeof setTimeout> | undefined;
    const fechar = () => {
      clearTimeout(espera);
      // Devolve o "title", que saiu só para o navegador não mostrar o dele por cima.
      if (dono && !dono.hasAttribute("title")) dono.setAttribute("title", texto);
      dono = null; if (b.matches(":popover-open")) b.hidePopover();
    };
    sumir.current = fechar;
    const mostrar = () => {
      if (!dono?.isConnected || dono.getAttribute("aria-expanded") === "true") return;
      b.textContent = texto; b.showPopover();
      const d = dono.getBoundingClientRect(), l = b.offsetWidth, h = b.offsetHeight, meio = d.left + d.width / 2;
      const x = Math.max(FOLGA, Math.min(meio - l / 2, document.documentElement.clientWidth - l - FOLGA)), acima = d.bottom + FOLGA + h > window.innerHeight - FOLGA;
      b.dataset.lado = acima ? "cima" : "baixo";
      b.style.left = `${x}px`; b.style.top = `${acima ? d.top - FOLGA - h : d.bottom + FOLGA}px`;
      b.style.setProperty("--seta", `${Math.max(12, Math.min(meio - x, l - 12))}px`);
    };
    const abrir = (alvo: EventTarget | null, ms: number) => {
      const e = alvo instanceof Element ? alvo.closest<HTMLElement>("a[title], button[title]") : null;
      if (!e || e === dono) return;
      fechar();
      const t = e.title.trim(); if (!t) return;
      // Quem já mostra o próprio nome por escrito não precisa do balão.
      if ([...e.querySelectorAll<HTMLElement>("span, b")].some((s) => s.offsetWidth > 1 && s.textContent?.trim() === t)) return;
      dono = e; texto = t; e.removeAttribute("title"); espera = setTimeout(mostrar, ms);
    };
    const passar = (e: PointerEvent) => { if (e.pointerType !== "mouse") return; if (dono && !dono.contains(e.target as Node)) fechar(); abrir(e.target, 120); };
    const focar = (e: FocusEvent) => { if (e.target instanceof Element && e.target.matches(":focus-visible")) abrir(e.target, 0); };
    const tecla = (e: KeyboardEvent) => { if (e.key === "Escape") fechar(); };
    const fora = () => fechar();
    document.addEventListener("pointerover", passar); document.addEventListener("focusin", focar); document.addEventListener("focusout", fora);
    document.addEventListener("pointerdown", fora, true); document.addEventListener("scroll", fora, true); document.addEventListener("keydown", tecla); document.documentElement.addEventListener("pointerleave", fora);
    return () => {
      fechar(); document.removeEventListener("pointerover", passar); document.removeEventListener("focusin", focar); document.removeEventListener("focusout", fora);
      document.removeEventListener("pointerdown", fora, true); document.removeEventListener("scroll", fora, true); document.removeEventListener("keydown", tecla); document.documentElement.removeEventListener("pointerleave", fora);
    };
  }, []);
  return <div ref={balao} popover="manual" className="dica" aria-hidden />;
}
