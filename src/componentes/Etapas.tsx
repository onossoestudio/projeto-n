"use client";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState, type ReactNode } from "react";
export type Etapa = { id: string; nome: string; nota?: string; conteudo: ReactNode };
/** Editor em três colunas: etapas, formulário com Anterior e Próximo, resumo ao vivo. */
export function Etapas({ etapas, lado, rotulo }: { etapas: Etapa[]; lado: ReactNode; rotulo: string }) {
  const [aqui, setAqui] = useState(etapas[0]!.id), n = Math.max(0, etapas.findIndex((e) => e.id === aqui)), e = etapas[n]!;
  return <div className="tres"><nav className="cartela etapas menu" aria-label={rotulo}><p className="sobre">{rotulo}</p>{etapas.map((x) => <button type="button" key={x.id} aria-pressed={x.id === e.id} onClick={() => setAqui(x.id)}><span>{x.nome}</span>{x.nota && <small>{x.nota}</small>}</button>)}</nav>
    <section className="cartela etapa"><h2>{e.nome}</h2><div className="campos">{e.conteudo}</div>
      <div className="linha passos-etapa"><button type="button" className="botao discreto" disabled={n === 0} onClick={() => setAqui(etapas[n - 1]!.id)}><ChevronLeft size={16} aria-hidden />Anterior</button><span className="suave pequeno">{n + 1} de {etapas.length}</span><button type="button" className="botao" disabled={n === etapas.length - 1} onClick={() => setAqui(etapas[n + 1]!.id)}>Próximo<ChevronRight size={16} aria-hidden /></button></div></section>
    {lado}</div>;
}
