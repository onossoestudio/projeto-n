"use client";
import { Search } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Cartao, Fila } from "./Cabeca";
export function ListaDocumentos({ base, docs, categorias, inicial, novo }: { base: string; docs: { id: string; titulo: string; categoria: string; nota: string }[]; categorias: Record<string, string>; inicial: string; novo: ReactNode }) {
  const [termo, setTermo] = useState(""), [cat, setCat] = useState(inicial), limpo = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const l = docs.filter((d) => (!cat || d.categoria === cat) && limpo(d.titulo).includes(limpo(termo)));
  return <><div className="ferramentas filtros"><label className="lupa"><Search size={16} aria-hidden /><input type="search" aria-label="Buscar documento" placeholder="Buscar documento" value={termo} onChange={(e) => setTermo(e.target.value)} /></label>
      <select aria-label="Categoria" value={cat} onChange={(e) => setCat(e.target.value)}><option value="">Todas as categorias</option>{Object.entries(categorias).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></div>
    <Fila novo={novo}>{l.map((d) => <Cartao key={d.id} href={`${base}/${d.id}`} sobre={categorias[d.categoria]} titulo={d.titulo}>{d.nota}</Cartao>)}</Fila>{!l.length && <p className="vazio">Nenhum documento com esse filtro.</p>}</>;
}
