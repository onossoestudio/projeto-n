"use client";
import { useEscrito } from "./Rascunhos";
import { useState } from "react";
import { zap } from "@/comum";
import { evitadas } from "@/nucleo/voz";
/** Texto editável antes de sair. Nada é enviado pelo app: abre no WhatsApp da pessoa ou copia. */
/** Outro texto de partida é outra mensagem: a edição anterior não se mistura com ela. */
export function MensagemPronta(p: Parameters<typeof Mensagem>[0]) { return <Mensagem key={p.texto} {...p} />; }
function Mensagem({ texto, telefone, evitar, linhas = 5 }: { texto: string; telefone: string | null; evitar: string; linhas?: number }) {
  const [t, setT] = useEscrito(`mensagem|${texto}`, texto), [copiado, setCopiado] = useState(false);
  const ruins = evitadas(t, evitar);
  return <div className="campos"><label className="campo">Mensagem<textarea rows={linhas} maxLength={2000} value={t} onChange={(e) => { setT(e.target.value); setCopiado(false); }} /><small>Confira antes de enviar. Não inclua diagnóstico nem resultado de exame.</small></label>
    {ruins.length > 0 && <p className="aviso">Você pediu para evitar: {ruins.join(", ")}.</p>}
    <p className="acoes"><button type="button" className="botao discreto" onClick={async () => { await navigator.clipboard.writeText(t); setCopiado(true); }}>{copiado ? "Copiado" : "Copiar"}</button>
      {telefone && <a className="botao discreto" target="_blank" rel="noopener noreferrer" href={zap(telefone, t)}>Abrir no WhatsApp</a>}</p></div>;
}
