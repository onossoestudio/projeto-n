"use client";
import { MessagesSquare, Sparkles, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Assistente } from "./Assistente";
export const abrirAssistente = () => void window.dispatchEvent(new Event("assistente"));
/** Botão flutuante da ficha e painel de conversa. Na ficha, fala só dela; fora, só perguntas gerais. */
export function Orbe({ motor }: { motor: string | null }) {
  const rota = usePathname(), paciente = /^\/pacientes\/([0-9a-f-]{36})(\/|$)/.exec(rota)?.[1] ?? null, [aberto, setAberto] = useState(false);
  useEffect(() => { const f = () => setAberto((v) => !v); window.addEventListener("assistente", f); return () => window.removeEventListener("assistente", f); }, []);
  if (rota === "/assistente" || rota.endsWith("/assistente")) return null;
  return <>
    {aberto && <aside className="bolha" aria-label="Assistente" onKeyDown={(e) => { if (e.key === "Escape") setAberto(false); }}>
      <header><div><p className="sobre">Assistente</p><b>{paciente ? "Sobre esta ficha" : "Pergunta geral"}</b></div>
        <span className="acoes"><Link className="icone" aria-label="Ver todas as conversas" title="Conversas" href={paciente ? `/pacientes/${paciente}/assistente` : "/assistente"} onClick={() => setAberto(false)}><MessagesSquare size={17} aria-hidden /></Link><button type="button" className="icone" aria-label="Fechar assistente" onClick={() => setAberto(false)}><X size={17} aria-hidden /></button></span></header>
      {motor === "Gemini" && <p className="aviso pequeno">Piloto com o Gemini: só dados fictícios.</p>}{!motor && <p className="aviso pequeno">Sem chave de IA. As respostas são de teste.</p>}
      <Assistente key={paciente ?? "geral"} paciente={paciente} conversa={null} inicial={[]} /></aside>}
    {paciente && !aberto && <button type="button" className="orbe" aria-label="Abrir assistente" title="Assistente" onClick={() => setAberto(true)}><Sparkles size={20} aria-hidden /></button>}
  </>;
}
