"use client";
import { useState } from "react";
import { dataBR, num } from "@/comum";
import { parear, type Quadro } from "@/nucleo/evolucao";
/** Começa com a primeira e a última. A pessoa troca as duas como quiser. */
export function Comparar({ quadro }: { quadro: Quadro }) {
  const n = quadro.datas.length, [x, setX] = useState(0), [y, setY] = useState(n - 1);
  const nome = (i: number) => { const d = quadro.datas[i]!, antes = quadro.datas.slice(0, i).filter((o) => o === d).length; return `${dataBR(d)}${antes ? ` (${antes + 1})` : ""}`; };
  const { linhas, metodosDiferentes } = parear(quadro, x, y);
  const campo = (rotulo: string, v: number, mudar: (i: number) => void, outro: number) => <label className="campo">{rotulo}<select value={v} onChange={(e) => mudar(Number(e.target.value))}>{quadro.datas.map((_, i) => <option key={i} value={i} disabled={i === outro}>{nome(i)}</option>).reverse()}</select></label>;
  return <section className="cartela comparar"><h2>Comparar avaliações</h2>
    <div className="par">{campo("Primeira", x, setX, y)}{campo("Segunda", y, setY, x)}</div>
    {metodosDiferentes && <p className="aviso">A gordura corporal foi medida de formas diferentes nessas datas. Por isso a diferença não aparece.</p>}
    <div aria-live="polite">{linhas.length ? <div className="rolagem"><table><thead><tr><th>Medida</th><th>{nome(Math.min(x, y))}</th><th>{nome(Math.max(x, y))}</th><th>Diferença</th></tr></thead>
      <tbody>{linhas.map((l) => <tr key={l.nome}><td>{l.nome}</td><td>{num(l.antes)}</td><td>{num(l.depois)}</td><td>{l.diferenca > 0 && "+"}{num(l.diferenca)}</td></tr>)}</tbody></table></div>
      : <p className="suave">Essas duas avaliações não têm medidas em comum.</p>}</div></section>;
}
