import { emBlocos } from "@/nucleo/folha";
/** O texto na tela igual ao que sai no PDF: subtítulos, parágrafos e listas. */
export const TextoDocumento = ({ texto }: { texto: string }) => <div className="documento">{emBlocos(texto).map((b, i) =>
  b.t === "lista" ? <ul key={i}>{b.itens.map((x, j) => <li key={j}>{x}</li>)}</ul> : b.t === "sub" ? <h3 key={i}>{b.texto}</h3> : "texto" in b ? <p key={i} className="quebra">{b.texto}</p> : null)}</div>;
