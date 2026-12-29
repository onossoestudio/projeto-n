import { ArrowLeft, Ellipsis, Plus } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Suspenso } from "./Janela";
/** Topo de cada tela: seção em cima, título, ações à direita. */
export function Cabeca({ sobre, titulo, nota, voltar, interna, children }: { sobre?: string; titulo: string; nota?: ReactNode; voltar?: [string, string]; /** A página já tem título acima, como na Biblioteca. */ interna?: boolean; children?: ReactNode }) {
  const Titulo = interna ? "h2" : "h1";
  return <header className="topo">{voltar && <Link className="icone volta" href={voltar[0]} aria-label={voltar[1]} title={voltar[1]}><ArrowLeft size={18} aria-hidden /></Link>}
    <div>{sobre && <p className="sobre">{sobre}</p>}<Titulo>{titulo}</Titulo>{nota && <p className="suave">{nota}</p>}</div>{children && <div className="acoes">{children}</div>}</header>;
}
/** Tela sem nada ainda: explica em uma frase e oferece o próximo passo. */
export function Vazia({ icone, titulo, children, acoes }: { icone: ReactNode; titulo: string; children: ReactNode; acoes?: ReactNode }) {
  return <section className="vazia"><span className="selo" aria-hidden>{icone}</span><h2>{titulo}</h2><p>{children}</p>{acoes && <div className="vazia-acoes">{acoes}</div>}</section>;
}
/** Fileira de cartões: o primeiro cria, os outros abrem. */
export function Fila({ novo, rola, children }: { novo?: ReactNode; rola?: boolean; children: ReactNode }) { return <ul className={rola ? "fila rola" : "fila"}>{novo && <li className="novo">{novo}</li>}{children}</ul>; }
export function Cartao({ href, sobre, titulo, atual, acao, children }: { href: string; sobre?: string; titulo: string; atual?: boolean; acao?: ReactNode; children?: ReactNode }) {
  return <li className="cartao" aria-current={atual ? "true" : undefined}><Link href={href} scroll={false}>{sobre && <span className="sobre">{sobre}</span>}<b className="numero">{titulo}</b>{children && <span className="suave pequeno">{children}</span>}</Link>{acao && <span className="cartao-mais"><Suspenso rotulo={`Opções de ${titulo}`} botao={<Ellipsis size={17} aria-hidden />}>{acao}</Suspenso></span>}</li>;
}
export const Mais = <Plus size={18} aria-hidden />;
