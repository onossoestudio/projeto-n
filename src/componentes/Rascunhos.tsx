"use client";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { apagar, desligarCofre, encostar, guardar, ler, ligarCofre, parados, resumir, type Ponto, type Rascunho } from "@/nucleo/rascunho";

/** O caminho até o formulário: qual janela ou edição estava aberta. Vai junto no rascunho para abrir de novo. */
const Caminho = createContext<Ponto | null>(null);
export const useCaminho = () => useContext(Caminho);
export function PontoDeVolta({ chave, estado, children }: Ponto & { children: ReactNode }) { return <Caminho.Provider value={{ chave, estado }}>{children}</Caminho.Provider>; }

let retomada: Ponto | null = null;
/** Com `jaAqui`, quem já está na tela atende. Sem, espera a próxima tela: a atual pode ter um botão igual. */
const anunciar = (p: Ponto, jaAqui: boolean) => { retomada = p; if (jaAqui) window.dispatchEvent(new Event("retomar")); setTimeout(() => { if (retomada === p) retomada = null; }, 8000); };
/** Reabre o que estava aberto quando a página caiu. A chave pode depender da tela, por isso aceita uma função. */
export function useRetomar(chave: string | (() => string), abrir: (estado: unknown) => void) {
  const f = useRef({ chave, abrir }); f.current = { chave, abrir };
  useEffect(() => {
    const ver = () => { const r = retomada, k = f.current.chave; if (r && r.chave === (typeof k === "function" ? k() : k)) { retomada = null; f.current.abrir(r.estado); } };
    ver(); window.addEventListener("retomar", ver);
    return () => window.removeEventListener("retomar", ver);
  }, []);
}
export const tituloDaTela = () => document.title.replace(/ \| [^|]*$/, "");
export const aqui = () => location.pathname + location.search;

/** Mora nos layouts: liga o cofre da conta e mostra onde a pessoa parou. */
export function Rascunhos({ dono, chave }: { dono: string; chave: string }) {
  const [parou, setParou] = useState<(Rascunho & { nome: string }) | null>(null), rotas = useRouter(), rota = usePathname();
  useEffect(() => {
    let vivo = true;
    void ligarCofre(dono, chave).then(parados).then(async ([p]) => {
      // A animação de entrada toca inteira antes: nada abre por cima dela.
      if (p) do await new Promise((ok) => setTimeout(ok, 150)); while (vivo && document.querySelector(".abertura"));
      if (!vivo || !p) return;
      if (p.caminho.split("?")[0] === location.pathname) { if (p.ponto) anunciar(p.ponto, true); } else setParou(p);
    }).catch(() => undefined);
    return () => { vivo = false; desligarCofre(); };
  }, [dono, chave]);
  if (!parou || parou.caminho.split("?")[0] === rota) return null;
  return <div className="parou" role="status"><p>Você parou em <b className="reservado">{parou.titulo}</b>. Está tudo guardado.</p><span className="acoes">
    <button type="button" className="botao" onClick={() => { const p = parou; setParou(null); if (p.ponto) anunciar(p.ponto, false); rotas.push(p.caminho); }}>Continuar</button>
    <button type="button" className="botao discreto" onClick={() => { apagar(parou.nome); setParou(null); }}>Descartar</button></span></div>;
}
/** Páginas abertas por link, sem conta: a chave sai do próprio código do link. Sem código, o prazo é curto. */
export function CofreDoLink({ codigo }: { codigo?: string }) {
  useEffect(() => {
    let vivo = true;
    void (async () => {
      if (!globalThis.crypto?.subtle) return;
      const b = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`rascunho:${codigo ?? location.pathname}`)));
      if (vivo) await ligarCofre(`link-${resumir(codigo ?? location.pathname)}`, btoa(String.fromCharCode(...b)), codigo ? 3 : 1 / 12);
    })().catch(() => undefined);
    return () => { vivo = false; desligarCofre(); };
  }, [codigo]);
  return null;
}
/** Como useState, mas o que a pessoa escreveu volta se a página cair. Para campos que não estão em um Formulario. */
export function useEscrito<T>(nome: string, inicial: T, geral = false) {
  const [v, setV] = useState(inicial), atual = useRef(inicial), mexeu = useRef(false), base = useRef(inicial), onde = useRef(""), caminho = useCaminho(), ponto = useRef(caminho); ponto.current = caminho;
  useEffect(() => {
    let vivo = true; mexeu.current = false;
    const lugar = resumir(`escrito|${geral ? "" : location.pathname}|${nome}`); onde.current = lugar;
    void ler<T>(lugar).then((g) => { if (vivo && g && !mexeu.current) { mexeu.current = true; atual.current = g.valor; setV(g.valor); guardar(lugar, montar); } });
    return () => { vivo = false; if (mexeu.current) encostar(lugar); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nome, geral]);
  const montar = () => (JSON.stringify(atual.current) === JSON.stringify(base.current) ? null : { valor: atual.current, caminho: aqui(), titulo: tituloDaTela(), ponto: ponto.current });
  const mudar = useCallback((x: T | ((a: T) => T)) => {
    atual.current = typeof x === "function" ? (x as (a: T) => T)(atual.current) : x; mexeu.current = true; setV(atual.current); if (onde.current) guardar(onde.current, montar);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  /** Depois de enviar: esvazia e apaga o que estava guardado. */
  const limpar = useCallback(() => { atual.current = base.current; mexeu.current = false; setV(base.current); if (onde.current) apagar(onde.current); }, []);
  return [v, mudar, limpar] as const;
}
