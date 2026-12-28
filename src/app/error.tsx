"use client";
export default function Falha({ reset }: { reset: () => void }) {
  return <div className="conta"><main><h1>Esta tela não abriu</h1><p className="suave">Nada do que já estava salvo foi perdido.</p><button className="botao" onClick={reset}>Tentar de novo</button></main></div>;
}
