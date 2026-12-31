"use client";
import { MessagesSquare, Sparkles, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { MOTORES, type Motor } from "@/nucleo/motores";
import { Assistente } from "./Assistente";
export const abrirAssistente = () => void window.dispatchEvent(new Event("assistente"));
/** Botão flutuante da ficha e painel de conversa. Na ficha, fala dela; em qualquer outra tela, busca a ficha de quem for citado. Fechar ou mudar de tela não perde a conversa. */
export function Orbe({ nutri, cadastra, anexa, motor, voz }: { nutri: boolean; cadastra: boolean; anexa: boolean; motor: Motor | null; voz: boolean }) {
  const rota = usePathname(), paciente = /^\/pacientes\/([0-9a-f-]{36})(\/|$)/.exec(rota)?.[1] ?? null, [aberto, setAberto] = useState(false), [usado, setUsado] = useState(false);
  useEffect(() => { if (aberto) setUsado(true); }, [aberto]);
  useEffect(() => { const f = () => setAberto((v) => !v); window.addEventListener("assistente", f); return () => window.removeEventListener("assistente", f); }, []);
  if (rota === "/assistente" || rota.endsWith("/assistente")) return null;
  return <>
    {(aberto || usado) && <aside className="bolha" hidden={!aberto} aria-label="Assistente" onKeyDown={(e) => { if (e.key === "Escape") setAberto(false); }}>
      <header><b>Assistente</b>
        <span className="acoes"><Link className="icone" aria-label="Ver todas as conversas" title="Conversas" href="/assistente" onClick={() => setAberto(false)}><MessagesSquare size={16} aria-hidden /></Link><button type="button" className="icone" aria-label="Fechar assistente" onClick={() => setAberto(false)}><X size={16} aria-hidden /></button></span></header>
      {motor && MOTORES[motor].soDemo && <p className="aviso pequeno">Pelo {motor}: só pacientes de demonstração.</p>}{!motor && <p className="aviso pequeno">Sem chave de IA. As respostas são de teste.</p>}
      <Assistente nutri={nutri} cadastra={cadastra} anexa={anexa} voz={voz} paciente={paciente} conversa={null} inicial={[]} /></aside>}
    {paciente && !aberto && <button type="button" className="orbe" aria-label="Abrir assistente" title="Assistente" onClick={() => setAberto(true)}><Sparkles size={20} aria-hidden /></button>}
  </>;
}
