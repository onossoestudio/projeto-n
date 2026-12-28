"use client";
import { Search } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { num } from "@/comum";
import { posicao, type Resultado } from "@/nucleo/exames";
/** Onde o valor cai em relação à faixa do laudo. A faixa ocupa o meio do traço. */
function Regua({ r }: { r: Resultado }) {
  if (r.valor === null || r.minimo === null || r.maximo === null || r.maximo <= r.minimo) return null;
  const x = Math.max(3, Math.min(117, 40 + ((r.valor - r.minimo) / (r.maximo - r.minimo)) * 40));
  return <svg className="regua" viewBox="0 0 120 14" width="120" height="14" aria-hidden><line x1="2" x2="118" y1="7" y2="7" /><line className="faixa" x1="40" x2="80" y1="7" y2="7" /><circle cx={x} cy="7" r="4" /></svg>;
}
export function TabelaExames({ resultados }: { resultados: Resultado[] }) {
  const [termo, setTermo] = useState(""), limpo = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const l = resultados.filter((r) => limpo(r.nome).includes(limpo(termo))), grupos = [...new Set(l.map((r) => r.grupo || "Outros"))];
  return <><label className="lupa"><Search size={16} aria-hidden /><input type="search" aria-label="Buscar marcador" placeholder="Buscar marcador" value={termo} onChange={(e) => setTermo(e.target.value)} /></label>
    <div className="rolagem"><table className="exames"><thead><tr><th>Marcador</th><th>Resultado</th><th>Referência do laudo</th></tr></thead>
      {grupos.map((g) => <tbody key={g}><tr className="grupo-exame"><th colSpan={3} scope="rowgroup">{g}</th></tr>{l.filter((r) => (r.grupo || "Outros") === g).map((r) => { const p = posicao(r), fora = p && p !== "Dentro da faixa"; return <tr key={r.id}><td><Link className="nome" scroll={false} href={`?exame=${encodeURIComponent(r.nome)}`} title="Ver evolução">{r.nome || "Sem nome"}</Link></td>
        <td><b>{r.valor !== null ? `${num(r.valor, 3)} ${r.unidade}` : r.texto || "Sem valor"}</b> <span className={fora ? "selo-estado cheio" : "selo-estado"}>{p ?? "Sem faixa"}</span></td>
        <td><Regua r={r} /><span className="suave pequeno">{r.minimo !== null && r.maximo !== null ? `${num(r.minimo, 3)} a ${num(r.maximo, 3)}` : r.minimo !== null ? `A partir de ${num(r.minimo, 3)}` : r.maximo !== null ? `Até ${num(r.maximo, 3)}` : "Não informada"}</span></td></tr>; })}</tbody>)}</table></div>
    {!l.length && <p className="vazio">{resultados.length ? "Nenhum marcador com esse nome." : "Esta coleta ainda não tem resultados."}</p>}</>;
}
