"use client";
import { useState } from "react";
import { dataBR, num } from "@/comum";
import { linhasDoDiario, parear, type Mes, type Quadro } from "@/nucleo/evolucao";
type Linha = { nome: string; antes: number | null; depois: number | null; casas?: number };
const extenso = (m: string) => new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC", month: "long", year: "numeric" }).format(new Date(`${m}-15T12:00:00Z`));
/** Começa com o primeiro e o último. A pessoa troca os dois como quiser, por data ou por mês. */
export function Comparar({ quadro, meses }: { quadro: Quadro; meses: Mes[] }) {
  const datas = quadro.datas.length > 1, porMeses = meses.length > 1, [mensal, setMensal] = useState(!datas), n = mensal ? meses.length : quadro.datas.length;
  const [par, setPar] = useState<[number, number]>([0, n - 1]), [x, y] = par, a = Math.min(x, y), b = Math.max(x, y);
  const data = (i: number) => { const d = quadro.datas[i]!, antes = quadro.datas.slice(0, i).filter((o) => o === d).length; return `${dataBR(d)}${antes ? ` (${antes + 1})` : ""}`; };
  const nome = (i: number) => (mensal ? `Mês ${meses[i]!.numero} (${extenso(meses[i]!.mes)})` : data(i)), curto = (i: number) => (mensal ? `Mês ${meses[i]!.numero}` : data(i));
  const ia = mensal ? meses[a]!.avaliacao : a, ib = mensal ? meses[b]!.avaliacao : b, medidas = ia !== null && ib !== null ? parear(quadro, ia, ib) : { linhas: [], metodosDiferentes: false };
  const linhas: Linha[] = [...medidas.linhas, ...(mensal ? linhasDoDiario(meses[a]!, meses[b]!).map((l) => ({ ...l, casas: 0 })) : [])];
  const semMedida = mensal ? [a, b].filter((i) => meses[i]!.avaliacao === null).map(curto) : [];
  const campo = (rotulo: string, v: number, mudar: (i: number) => void, outro: number) => <label className="campo">{rotulo}<select value={v} onChange={(e) => mudar(Number(e.target.value))}>{Array.from({ length: n }, (_, i) => <option key={i} value={i} disabled={i === outro}>{nome(i)}</option>).reverse()}</select></label>;
  const trocar = (m: boolean) => { setMensal(m); setPar([0, (m ? meses.length : quadro.datas.length) - 1]); };
  return <section className="cartela comparar"><h2>Comparar</h2>
    {datas && porMeses && <div className="alternar largo" role="group" aria-label="Comparar por"><button type="button" aria-pressed={!mensal} onClick={() => trocar(false)}>Por data</button><button type="button" aria-pressed={mensal} onClick={() => trocar(true)}>Por mês</button></div>}
    <div className={mensal ? "par longo" : "par"}>{campo(mensal ? "Primeiro mês" : "Primeira", x, (i) => setPar([i, y]), y)}{campo(mensal ? "Segundo mês" : "Segunda", y, (i) => setPar([x, i]), x)}</div>
    {semMedida.length > 0 && <p className="suave">{semMedida.join(" e ")} sem avaliação liberada: só o diário aparece.</p>}
    {medidas.metodosDiferentes && <p className="aviso">A gordura corporal foi medida de formas diferentes nessas datas. Por isso a diferença não aparece.</p>}
    <div aria-live="polite">{linhas.length ? <div className="rolagem"><table><thead><tr><th>{mensal ? "Dado" : "Medida"}</th><th>{curto(a)}</th><th>{curto(b)}</th><th>Diferença</th></tr></thead>
      <tbody>{linhas.map((l) => { const dif = l.antes !== null && l.depois !== null ? Math.round((l.depois - l.antes) * 10) / 10 || 0 : null; return <tr key={l.nome}><td>{l.nome}</td><td>{l.antes === null ? "–" : num(l.antes, l.casas)}</td><td>{l.depois === null ? "–" : num(l.depois, l.casas)}</td><td>{dif === null ? "–" : `${dif > 0 ? "+" : ""}${num(dif, l.casas)}`}</td></tr>; })}</tbody></table></div>
      : <p className="suave">{mensal ? "Esses dois meses não têm dados em comum." : "Essas duas avaliações não têm medidas em comum."}</p>}</div>
    {mensal && <p className="suave pequeno">Vale a última avaliação liberada em cada mês. O mês atual conta até hoje.</p>}</section>;
}
