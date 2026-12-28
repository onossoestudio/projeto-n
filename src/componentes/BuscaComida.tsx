"use client";
import { useEffect, useRef, useState } from "react";
import { num } from "@/comum";
import type { Comida } from "@/nucleo/plano";
import { buscarComida } from "@/servidor/acoes-plano";
export function BuscaComida({ rotulo, escolher, so }: { rotulo: string; escolher: (c: Comida) => void; so?: "alimento" | "receita" }) {
  const [termo, setTermo] = useState(""), [lista, setLista] = useState<Comida[] | null>(null), vez = useRef(0);
  useEffect(() => {
    const eu = ++vez.current;
    if (termo.trim().length < 2) { setLista(null); return; }
    const t = setTimeout(() => void buscarComida(termo, so).then((r) => eu === vez.current && setLista(r)).catch(() => eu === vez.current && setLista([])), 220);
    return () => clearTimeout(t);
  }, [termo, so]);
  return (
    <div className="comida"><input type="search" value={termo} aria-label={rotulo} placeholder={rotulo} onChange={(e) => setTermo(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") setTermo(""); }} />
      {lista && <ul className="achados">{lista.map((c) => <li key={c.id}><button type="button" onClick={() => { escolher(c); setTermo(""); }}><span>{c.nome}</span><small>{c.n.kcal === undefined ? "Energia sem dado" : `${num(c.n.kcal, 0)} kcal em 100 g`}, {c.fonte}</small></button></li>)}
        {lista.length === 0 && <li className="vazio">Nada encontrado. Você pode cadastrar o alimento na biblioteca.</li>}</ul>}</div>
  );
}
