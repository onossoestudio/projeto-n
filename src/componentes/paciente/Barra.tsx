"use client";
import { Bell, Camera, HeartPulse, Home, Menu, MessageCircle, Utensils, X, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLayoutEffect, useRef, useState } from "react";
import { iniciaisDe } from "@/comum";
import { EM_ORDEM, abaDe } from "./funcoes";
const ITENS: [string, string, LucideIcon][] = [["/app", "Início", Home], ["/app/plano", "Plano", Utensils], ["/app/diario", "Diário", Camera], ["/app/comunicacao", "Comunicação", MessageCircle], ["/app/acompanhamento", "Acompanhar", HeartPulse]];
export function BarraPaciente({ consultorio, logo, nome, novos, recados, pendentes }: { consultorio: string; logo: string | null; nome: string; novos: number; recados: number; pendentes: number }) {
  const rota = usePathname(), aqui = abaDe(rota), [menu, setMenu] = useState(false), [olhou, setOlhou] = useState(0), conta: Record<string, number> = { "/app/conversa": recados, "/app/monitoramento": pendentes, "/app/avisos": novos };
  // Um clique no sino zera o número. Se chegar aviso novo, ele volta.
  if (novos < olhou) setOlhou(novos);
  const noSino = novos > olhou ? novos - olhou : 0;
  return <>
    <header className="pac-topo"><button type="button" className="icone" aria-label="Abrir menu" aria-haspopup="dialog" onClick={() => setMenu(true)}><Menu size={20} aria-hidden /></button>
      <Link href="/app" className="marca">{logo ? <img src={`/api/app/logo?v=${logo}`} alt={consultorio} /> : consultorio}</Link>
      <Link href="/app/avisos" className="icone" onClick={() => setOlhou(novos)} aria-label={noSino ? `Avisos: ${noSino} novos` : "Avisos"}><Bell size={20} aria-hidden />{noSino > 0 && <span className="conta-sino">{noSino > 9 ? "9+" : noSino}</span>}</Link>
      <Link href="/app/conta" className="iniciais" aria-label="Sua conta">{iniciaisDe(nome)}</Link></header>
    <nav className="pac-nav" aria-label="Principal">{ITENS.map(([h, t, I]) => <Link key={h} href={h} aria-current={aqui === h ? "page" : undefined}><I size={20} aria-hidden /><span>{t}</span>{h === "/app/comunicacao" && recados + pendentes > 0 && <i className="ponto" aria-label="Há algo novo" />}</Link>)}</nav>
    {menu && <Gaveta rota={rota} conta={conta} fechar={() => setMenu(false)} />}
  </>;
}
/** Menu lateral com tudo, em ordem alfabética. */
function Gaveta({ rota, conta, fechar }: { rota: string; conta: Record<string, number>; fechar: () => void }) {
  const caixa = useRef<HTMLDialogElement>(null), relogio = useRef<ReturnType<typeof setTimeout>>(undefined);
  useLayoutEffect(() => { const d = caixa.current!; if (!d.open) d.showModal(); return () => { clearTimeout(relogio.current); d.close(); }; }, []);
  const sair = () => { const d = caixa.current; if (!d || matchMedia("(prefers-reduced-motion: reduce)").matches) return fechar(); if (d.classList.contains("saindo")) return; d.classList.add("saindo"); relogio.current = setTimeout(fechar, 180); };
  return <dialog ref={caixa} className="gaveta" aria-label="Menu" onCancel={(e) => { e.preventDefault(); sair(); }} onMouseDown={(e) => { if (e.target === caixa.current) sair(); }}>
    <div><header><b>Menu</b><button type="button" className="icone" aria-label="Fechar" onClick={sair}><X size={20} aria-hidden /></button></header>
      <nav aria-label="Todas as funções">{EM_ORDEM.map(({ rota: h, nome, Icone }) => <Link key={h} href={h} aria-current={rota === h ? "page" : undefined} onClick={fechar}><Icone size={20} aria-hidden /><span>{nome}</span>{!!conta[h] && <span className="selo-estado cheio">{conta[h]}</span>}</Link>)}</nav></div></dialog>;
}
