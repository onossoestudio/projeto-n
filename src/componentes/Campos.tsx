"use client";
import { useState } from "react";
/** Número com vírgula ou ponto. Só avisa a mudança quando o texto é um número. */
export function Numero({ rotulo, valor, mudar, unidade, travado, ajuda }: { rotulo: string; valor: number | null | undefined; mudar: (v: number | null) => void; unidade?: string; travado?: boolean; ajuda?: string }) {
  const [texto, setTexto] = useState(valor === null || valor === undefined ? "" : String(valor).replace(".", ","));
  const [visto, setVisto] = useState(valor);
  if (valor !== visto) { // valor mudou por fora: atualiza o texto sem atrapalhar a digitação
    setVisto(valor);
    if (Number(texto.replace(",", ".")) !== (valor ?? 0) || (valor === null && texto)) setTexto(valor === null || valor === undefined ? "" : String(valor).replace(".", ","));
  }
  const ruim = texto.trim() !== "" && !/^-?\d+([.,]\d+)?$/.test(texto.trim());
  return (
    <label className="campo"><span>{rotulo}{unidade && <span className="unidade"> ({unidade})</span>}</span>
      <input inputMode="decimal" value={texto} readOnly={travado} aria-invalid={ruim} onChange={(e) => {
        const t = e.target.value; setTexto(t);
        if (t.trim() === "") { setVisto(null); mudar(null); }
        else if (/^-?\d+([.,]\d+)?$/.test(t.trim())) { const v = Number(t.trim().replace(",", ".")); setVisto(v); mudar(v); }
      }} />
      {ruim ? <small>Use só números.</small> : ajuda && <small>{ajuda}</small>}
    </label>
  );
}
export function Area({ rotulo, valor, mudar, ajuda, travado, linhas = 4, max = 20000 }: { rotulo: string; valor: string; mudar: (v: string) => void; ajuda?: string; travado?: boolean; linhas?: number; max?: number }) {
  return <label className="campo">{rotulo}<textarea rows={linhas} maxLength={max} value={valor} readOnly={travado} onChange={(e) => mudar(e.target.value)} />{ajuda && <small>{ajuda}</small>}</label>;
}
export const novoId = () => crypto.randomUUID().slice(0, 12);
