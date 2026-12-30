import Link from "next/link";
import { FUNCOES } from "./funcoes";
/** Cartões de uma aba: ícone, nome e uma linha do que há dentro. */
export function Aba({ onde, conta = {} }: { onde: "comunicacao" | "acompanhamento"; conta?: Record<string, number> }) {
  return <ul className="pilha">{FUNCOES.filter((f) => f.onde === onde).map(({ rota, nome, texto, Icone }) => <li key={rota}><Link href={rota} className="cartela faixa"><span className="selo" aria-hidden><Icone size={20} /></span><span><b>{nome}</b><span className="suave">{texto}</span></span>{!!conta[rota] && <span className="selo-estado cheio" aria-label={`${conta[rota]} novos`}>{conta[rota]}</span>}</Link></li>)}</ul>;
}
