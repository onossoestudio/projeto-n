import { dataBR } from "@/comum";
import type { Bloco } from "@/nucleo/folha";
import { Grafico } from "../Grafico";
/** Mostra na tela o mesmo conteúdo do PDF entregue. */
export function FolhaNaTela({ blocos }: { blocos: Bloco[] }) {
  return <div className="folha-tela">{blocos.map((b, i) => b.t === "titulo" ? <h2 key={i}>{b.texto}</h2> : b.t === "sub" ? <h3 key={i}>{b.texto}</h3> : b.t === "texto" ? <p key={i} className="quebra">{b.texto}</p> : b.t === "nota" ? <p key={i} className="suave quebra">{b.texto}</p>
    : b.t === "lista" ? <ul key={i} className="itens">{b.itens.map((x, j) => <li key={j}><Item texto={x} /></li>)}</ul>
    : b.t === "tabela" ? <div key={i} className="rolagem"><table><thead><tr>{b.cab.map((c) => <th key={c}>{c}</th>)}</tr></thead><tbody>{b.linhas.map((l, j) => <tr key={j}>{l.map((c, k) => <td key={k}>{c}</td>)}</tr>)}</tbody></table></div>
    : b.t === "grafico" ? <Grafico key={i} titulo={b.titulo} unidade={b.unidade} eixo="data" series={[{ nome: b.titulo.split(" ")[0]!.replace(",", ""), pontos: b.pontos.map((p) => ({ x: Date.parse(`${p.data}T12:00:00Z`), y: p.valor, rotulo: dataBR(p.data) })) }]} />
    : b.t === "foto" ? <img key={i} src={`/api/app/arquivo/${b.arquivo}`} alt="Foto do prato" loading="lazy" /> : null)}</div>;
}
/** Alimento em destaque, quantidade ao lado e trocas embaixo. */
function Item({ texto }: { texto: string }) {
  const m = /^([^:]{2,120}): (.*?)(?:\. Pode trocar por: (.*))?$/s.exec(texto);
  if (!m) return <>{texto}</>;
  return <><span className="linha-item"><b>{m[1]}</b><span>{m[2]}</span></span>{m[3] && <details className="trocas"><summary>Trocas</summary><ul>{m[3].split("; ").map((t) => <li key={t}>{t}</li>)}</ul></details>}</>;
}
