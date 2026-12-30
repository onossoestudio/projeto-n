"use client";
import { useState } from "react";
import { num } from "@/comum";
type Grupo = { nome: string; kcal: number | null; itens: { nome: string; medida: string; gramas: number }[] };
const liso = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
export function Substituicoes({ grupos }: { grupos: Grupo[] }) {
  const [busca, setBusca] = useState(""), t = liso(busca.trim()), l = grupos.map((g) => ({ ...g, itens: t && !liso(g.nome).includes(t) ? g.itens.filter((i) => liso(i.nome).includes(t)) : g.itens })).filter((g) => g.itens.length);
  return <><label className="campo">Buscar alimento<input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Batata" /></label>
    <div className="pilha" aria-live="polite">{l.map((g) => <details key={`${g.nome}${!!t}`} className="cartela recolhe" open={!!t || undefined}><summary><h2>{g.nome}</h2><span className="suave">{g.kcal ? `${num(g.kcal, 0)} kcal` : g.itens.length}</span></summary>
      <ul className="trocas-lista">{g.itens.map((i, n) => <li key={i.nome} className="linha-item"><span>{n > 0 && "ou "}<b>{i.nome}</b></span><span>{i.medida ? `${i.medida} (${num(i.gramas, 0)} g)` : `${num(i.gramas, 0)} g`}</span></li>)}</ul></details>)}
      {!l.length && <p className="vazio">Nenhum alimento com esse nome na sua lista.</p>}</div></>;
}
