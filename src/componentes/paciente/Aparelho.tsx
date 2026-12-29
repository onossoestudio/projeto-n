"use client";
import { Download, Share2, SquarePlus } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { desligarAvisos, ligarAvisos } from "@/servidor/acoes-paciente";
import { avisar } from "../Janela";
type Convite = Event & { prompt: () => Promise<void> };
/** Aberto pelo ícone, sem a barra do navegador. */
const instalado = () => matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
const ehApple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
export function Instalar() {
  const [e, setE] = useState<{ pronto: boolean; apple: boolean } | null>(null), [c, setC] = useState<Convite | null>(null);
  useEffect(() => { setE({ pronto: instalado(), apple: ehApple() }); const o = (x: Event) => { x.preventDefault(); setC(x as Convite); }; window.addEventListener("beforeinstallprompt", o); return () => window.removeEventListener("beforeinstallprompt", o); }, []);
  if (!e) return null;
  if (e.pronto) return <section className="cartela"><h2>Ícone na tela de início</h2><p className="suave">Pronto. Você está usando pelo ícone.</p></section>;
  const iphone = <><h3 className="secao">No iPhone</h3><ol className="passos"><li>Abra esta página no Safari.</li><li>Toque em <b>Compartilhar</b> <Share2 size={16} aria-hidden />.</li><li>Role e toque em <b>Adicionar à Tela de Início</b> <SquarePlus size={16} aria-hidden />.</li><li>Toque em <b>Adicionar</b>.</li><li>Abra pelo ícone novo e entre com seu e-mail e senha.</li></ol></>;
  const android = <><h3 className="secao">No Android</h3><ol className="passos"><li>Abra esta página no Chrome.</li><li>Toque nos três pontos, no alto da tela.</li><li>Toque em <b>Adicionar à tela inicial</b> e depois em <b>Instalar</b>.</li><li>Abra pelo ícone novo.</li></ol></>;
  return <section className="cartela"><h2>Ícone na tela de início</h2><p className="suave">Fica igual a um aplicativo, sem baixar nada da loja.</p>{c && <p className="acoes"><button type="button" className="botao" onClick={() => void c.prompt().then(() => setC(null))}><Download size={16} aria-hidden />Adicionar agora</button></p>}{e.apple ? <>{iphone}{android}</> : <>{android}{iphone}</>}</section>;
}
const chaveBytes = (t: string) => Uint8Array.from(atob(t.replace(/-/g, "+").replace(/_/g, "/")), (x) => x.charCodeAt(0));
export function AvisosAparelho({ chave }: { chave: string | null }) {
  const [s, setS] = useState<"vendo" | "sem" | "instalar" | "negado" | "desligado" | "ligado">("vendo"), [indo, setIndo] = useState(false), [erro, setErro] = useState("");
  useEffect(() => { void (async () => {
    if (!("PushManager" in window) || !("serviceWorker" in navigator) || !("Notification" in window)) return setS(ehApple() && !instalado() ? "instalar" : "sem");
    if (Notification.permission === "denied") return setS("negado");
    setS((await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription()) ? "ligado" : "desligado");
  })().catch(() => setS("sem")); }, []);
  async function ligar() {
    setIndo(true); setErro("");
    try {
      if ((await Notification.requestPermission()) !== "granted") { setS(Notification.permission === "denied" ? "negado" : "desligado"); return; }
      const i = await (await navigator.serviceWorker.ready).pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: chaveBytes(chave!) }), r = await ligarAvisos(i.toJSON());
      if (r.erro) { await i.unsubscribe(); setErro(r.erro); } else { setS("ligado"); avisar(r.ok!); }
    } catch { setErro("Não foi possível ligar os avisos agora."); } finally { setIndo(false); }
  }
  async function desligar() {
    setIndo(true);
    try { const i = await (await navigator.serviceWorker.ready).pushManager.getSubscription(); if (i) { await desligarAvisos(i.endpoint); await i.unsubscribe(); } setS("desligado"); avisar("Avisos desligados neste aparelho."); } catch { setErro("Não foi possível desligar agora."); } finally { setIndo(false); }
  }
  if (!chave) return <section className="cartela"><h2>Avisos no celular</h2><p className="suave">Ainda não estão disponíveis. As novidades aparecem no sino.</p></section>;
  return <section className="cartela"><h2>Avisos no celular</h2><p className="suave">O texto é curto e nunca traz seu nome nem dado de saúde.</p>
    {s === "instalar" && <p>No iPhone, os avisos funcionam depois que você adiciona o ícone à Tela de Início. <Link href="/app/instalar">Ver como fazer</Link></p>}
    {s === "sem" && <p>Este navegador não recebe avisos. As novidades continuam no sino.</p>}
    {s === "negado" && <p>Os avisos estão bloqueados nos ajustes do aparelho. Libere lá e volte aqui.</p>}
    {erro && <p className="aviso erro" role="alert">{erro}</p>}
    {s === "desligado" && <p className="acoes"><button type="button" className="botao" disabled={indo} onClick={() => void ligar()}>Ligar avisos</button></p>}
    {s === "ligado" && <p className="acoes"><span>Ligados neste aparelho.</span><button type="button" className="botao discreto" disabled={indo} onClick={() => void desligar()}>Desligar</button></p>}</section>;
}
/** Convite para instalar, só para quem ainda está no navegador e não dispensou. */
export function LembrarIcone() {
  const [ver, setVer] = useState(false);
  useEffect(() => { try { setVer(!instalado() && matchMedia("(pointer: coarse)").matches && !localStorage.getItem("icone-dispensado")); } catch { /* sem memória no navegador, não insiste */ } }, []);
  return ver ? <section className="cartela faixa"><p>Deixe este espaço na tela de início do celular.</p><span className="acoes"><Link className="botao discreto" href="/app/instalar">Ver como</Link><button type="button" className="texto" onClick={() => { localStorage.setItem("icone-dispensado", "1"); setVer(false); }}>Agora não</button></span></section> : null;
}
