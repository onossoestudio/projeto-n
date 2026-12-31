"use client";
import { X } from "lucide-react";
import { createContext, useContext, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { PontoDeVolta, useRetomar } from "./Rascunhos";

/** Quem está dentro de uma janela recebe aqui como fechá-la. Fora dela, vem nulo. */
const Fechar = createContext<(() => void) | null>(null);
export const useJanela = () => useContext(Fechar);
const Titulo = createContext<string | null>(null);
export const useTituloDaJanela = () => useContext(Titulo);
/** Aviso curto no rodapé da tela, some sozinho. */
export const avisar = (texto: string) => void window.dispatchEvent(new CustomEvent("aviso", { detail: texto }));

type Cara = { titulo: string; sobre?: string; icone?: ReactNode; larga?: boolean; children: ReactNode };
export function Janela({ fechar, titulo, sobre, icone, larga, children }: Cara & { fechar: () => void }) {
  const caixa = useRef<HTMLDialogElement>(null), nome = useId();
  const relogio = useRef<ReturnType<typeof setTimeout>>(undefined);
  useLayoutEffect(() => { const d = caixa.current!; if (!d.open) d.showModal(); d.querySelector<HTMLElement>("[data-foco]")?.focus(); return () => { clearTimeout(relogio.current); d.close(); }; }, []);
  /** Sai com um esmaecer curto. Quem pediu menos movimento fecha na hora. */
  const sair = () => { const d = caixa.current; if (!d || matchMedia("(prefers-reduced-motion: reduce)").matches) return fechar(); if (d.classList.contains("saindo")) return; d.classList.add("saindo"); relogio.current = setTimeout(fechar, 140); };
  return (
    <dialog ref={caixa} className={larga ? "janela larga" : "janela"} aria-labelledby={nome} onCancel={(e) => { e.preventDefault(); sair(); }}
      onMouseDown={(e) => { if (e.target === caixa.current) sair(); }} onClick={(e) => { const a = (e.target as Element).closest("a[href]"); if (a && !a.hasAttribute("target")) fechar(); }}>
      <div className="janela-corpo">
        <header>{icone && <span className="selo" aria-hidden>{icone}</span>}<div>{sobre && <p className="sobre">{sobre}</p>}<h2 id={nome}>{titulo}</h2></div>
          <button type="button" className="icone" aria-label="Fechar" onClick={sair}><X size={20} aria-hidden /></button></header>
        <Fechar.Provider value={fechar}><Titulo.Provider value={titulo}>{children}</Titulo.Provider></Fechar.Provider>
      </div>
    </dialog>
  );
}
export function BotaoJanela({ botao, rotulo, classe = "botao", inicial = false, travado, ...cara }: Cara & { botao: ReactNode; rotulo?: string; classe?: string; inicial?: boolean; travado?: boolean }) {
  const [aberta, setAberta] = useState(inicial), eu = useRef<HTMLButtonElement>(null), nome = `${cara.titulo}|${cara.sobre ?? ""}`;
  // Botões iguais na mesma tela, como os de uma lista, se distinguem pela ordem.
  const [chave, setChave] = useState(""), lugar = () => `janela|${nome}|${[...document.querySelectorAll<HTMLElement>("[data-janela]")].filter((x) => x.dataset.janela === nome).indexOf(eu.current!)}`;
  const abrir = () => { setChave(lugar()); setAberta(true); };
  useRetomar(lugar, abrir);
  return <><button ref={eu} data-janela={nome} type="button" className={classe} aria-label={rotulo} title={rotulo} aria-haspopup="dialog" disabled={travado} onClick={abrir}>{botao}</button>{aberta && <PontoDeVolta chave={chave || `janela|${nome}|0`}><Janela {...cara} fechar={() => setAberta(false)} /></PontoDeVolta>}</>;
}
export function Avisos() {
  const [texto, setTexto] = useState("");
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const ouvir = (e: Event) => { setTexto((e as CustomEvent<string>).detail); clearTimeout(t); t = setTimeout(() => setTexto(""), 5000); };
    window.addEventListener("aviso", ouvir);
    return () => { window.removeEventListener("aviso", ouvir); clearTimeout(t); };
  }, []);
  return <div className="avisos" role="status">{texto && <p className="pilula">{texto}<button type="button" className="icone" aria-label="Fechar aviso" onClick={() => setTexto("")}><X size={16} aria-hidden /></button></p>}</div>;
}
/** Botão que abre uma lista logo abaixo. Fecha ao clicar fora, em um link ou com Esc. */
export function Suspenso({ botao, rotulo, classe = "icone", lado = "direita", aoAbrir, children }: { botao: ReactNode; rotulo: string; classe?: string; lado?: "direita" | "esquerda"; aoAbrir?: () => void; children: ReactNode }) {
  const [aberto, abrir] = useState(false), [saindo, setSaindo] = useState(false), relogio = useRef<ReturnType<typeof setTimeout>>(undefined), caixa = useRef<HTMLDivElement>(null);
  /** A lista some com um esmaecer curto, como a janela. */
  const setAberto = (v: boolean) => { clearTimeout(relogio.current); if (v) { setSaindo(false); abrir(true); } else { setSaindo(true); relogio.current = setTimeout(() => { abrir(false); setSaindo(false); }, 140); } };
  useEffect(() => () => clearTimeout(relogio.current), []);
  useEffect(() => {
    if (!aberto || saindo) return;
    const fora = (e: Event) => { if (!caixa.current?.contains(e.target as Node)) setAberto(false); };
    const tecla = (e: KeyboardEvent) => { if (e.key === "Escape") { setAberto(false); caixa.current?.querySelector("button")?.focus(); } };
    document.addEventListener("pointerdown", fora); document.addEventListener("keydown", tecla); document.addEventListener("focusin", fora);
    return () => { document.removeEventListener("pointerdown", fora); document.removeEventListener("keydown", tecla); document.removeEventListener("focusin", fora); };
  }, [aberto, saindo]);
  return <div className="suspenso" ref={caixa}><button type="button" className={classe} aria-label={rotulo} title={rotulo} aria-expanded={aberto && !saindo} onClick={() => { const abre = !aberto || saindo; if (abre) aoAbrir?.(); setAberto(abre); }}>{botao}</button>
    {aberto && <div className={`cortina ${lado}${saindo ? " saindo" : ""}`} onClick={(e) => { if ((e.target as Element).closest("a, [data-fecha]")) setAberto(false); }}>{children}</div>}</div>;
}
