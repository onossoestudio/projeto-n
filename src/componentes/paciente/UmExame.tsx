"use client";
import { useState } from "react";
import { dataBR, num } from "@/comum";
import { Grafico } from "../Grafico";
/** O caminho de um exame ao longo das coletas liberadas. */
export function UmExame({ series }: { series: { nome: string; pontos: { data: string; valor: number }[] }[] }) {
  const [n, setN] = useState(0), s = series[n] ?? series[0]!, unidade = /\(([^()]*)\)$/.exec(s.nome)?.[1] ?? "";
  return <section className="cartela"><h2>Evolução de um exame</h2><label className="campo">Exame<select value={n} onChange={(e) => setN(Number(e.target.value))}>{series.map((x, i) => <option key={x.nome} value={i}>{x.nome}</option>)}</select></label>
    <Grafico key={s.nome} titulo={s.nome.replace(/ \([^()]*\)$/, "")} unidade={unidade} casas={2} eixo="data" series={[{ nome: s.nome.slice(0, 12), pontos: s.pontos.map((p) => ({ x: Date.parse(`${p.data}T12:00:00Z`), y: p.valor, rotulo: dataBR(p.data) })) }]} />
    <ul className="lista">{[...s.pontos].reverse().map((p, i) => <li key={i} className="linha-item"><span>{dataBR(p.data)}</span><b>{num(p.valor, 3)} {unidade}</b></li>)}</ul></section>;
}
