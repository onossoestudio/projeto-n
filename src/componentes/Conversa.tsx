"use client";
import { useEscrito } from "./Rascunhos";
import { Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { dataISO, diaLongo, hora } from "@/comum";
import type { Estado } from "@/servidor/acao";
export type Recado = { id: string; equipe: boolean; texto: string; em: Date; lido: boolean };
/** Conversa entre paciente e nutricionista. A mesma tela serve aos dois lados: muda só quem é "eu". */
export function Conversa({ lista, eu, enviar, ler, fechada }: { lista: Recado[]; eu: "equipe" | "paciente"; enviar: (texto: string) => Promise<Estado>; ler: () => Promise<void>; fechada?: string }) {
  const [texto, setTexto, limpar] = useEscrito("conversa", ""), [erro, setErro] = useState(""), [indo, setIndo] = useState(false), rotas = useRouter(), fim = useRef<HTMLDivElement>(null), campo = useRef<HTMLTextAreaElement>(null);
  const meu = (r: Recado) => r.equipe === (eu === "equipe"), novos = lista.filter((r) => !meu(r) && !r.lido).map((r) => r.id).join(), ultima = lista.at(-1)?.id;
  useEffect(() => { fim.current?.scrollIntoView({ block: "end" }); }, [ultima]);
  // Só conta como lida com a tela à vista.
  useEffect(() => {
    if (!novos) return;
    const ver = () => { if (document.visibilityState === "visible") void ler().then(() => rotas.refresh()).catch(() => undefined); };
    ver(); document.addEventListener("visibilitychange", ver);
    return () => document.removeEventListener("visibilitychange", ver);
  }, [novos]); // eslint-disable-line
  useEffect(() => { const t = setInterval(() => { if (document.visibilityState === "visible" && navigator.onLine) rotas.refresh(); }, 15_000); return () => clearInterval(t); }, [rotas]);
  async function mandar(e?: FormEvent) {
    e?.preventDefault(); const t = texto.trim(); if (!t || indo) return;
    setIndo(true); setErro("");
    const r = await enviar(t).catch((): Estado => ({ erro: "Sem conexão. A mensagem não foi enviada, mas continua aqui." }));
    if (r.erro) setErro(r.erro); else { limpar(); rotas.refresh(); }
    setIndo(false); campo.current?.focus();
  }
  return <section className="papo">
    <ol aria-live="polite">{lista.map((r, n) => { const d = dataISO(r.em), novoDia = !n || dataISO(lista[n - 1]!.em) !== d; return <li key={r.id} className={meu(r) ? "meu" : undefined}>{novoDia && <p className="papo-dia">{diaLongo(r.em)}</p>}<div><p className="quebra">{r.texto}</p><small>{hora(r.em)}{meu(r) && r.lido && ", lida"}</small></div></li>; })}</ol>
    {!lista.length && <p className="vazio">Nenhuma mensagem ainda.</p>}<div ref={fim} />
    {erro && <p className="aviso erro" role="alert">{erro}</p>}
    {fechada ? <p className="aviso">{fechada}</p> : <form onSubmit={mandar} className="papo-campo"><textarea ref={campo} rows={1} maxLength={2000} value={texto} aria-label="Mensagem" placeholder="Escreva uma mensagem" onChange={(e) => setTexto(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && matchMedia("(pointer: fine)").matches) { e.preventDefault(); void mandar(); } }} />
      <button className="botao" disabled={indo || !texto.trim()} aria-label="Enviar"><Send size={20} aria-hidden /></button></form>}</section>;
}
