import { Check, ChevronRight } from "lucide-react";
import Link from "next/link";
import type { Passo } from "@/servidor/guia";
import { mudarGuia } from "@/servidor/acoes-cuidado";
import { Formulario } from "./Formulario";
const conta = (l: Passo[]) => { const p = l.filter((x) => !x.opcional); return [p.filter((x) => x.feito).length, p.length] as const; };
export function ListaGuia({ passos }: { passos: Passo[] }) {
  return <ul className="limpo guia">{passos.map((p) => <li key={p.href} data-feito={p.feito || undefined}><Link href={p.href}><span className="selo" aria-hidden>{p.feito && <Check size={16} />}</span><span><b>{p.nome}</b><small>{p.feito ? "Feito" : p.texto}{p.opcional && !p.feito && " Opcional."}</small></span><ChevronRight size={16} aria-hidden /></Link></li>)}</ul>;
}
/** No Início, só os três próximos. Some quando termina ou quando a pessoa dispensa. */
export function CartaoGuia({ passos }: { passos: Passo[] }) {
  const [feitos, total] = conta(passos), faltam = passos.filter((p) => !p.feito && !p.opcional).slice(0, 3);
  if (!faltam.length) return null;
  return <section className="cartela"><div className="linha titulo"><div><p className="sobre">{feitos} de {total} essenciais prontos</p><h2>Primeiros passos</h2></div><Link href="/primeiros-passos">Ver tudo</Link></div><progress max={total} value={feitos} aria-label="Primeiros passos concluídos" /><ListaGuia passos={faltam} /><Dispensar fechado={false} /></section>;
}
export const Dispensar = ({ fechado }: { fechado: boolean }) => <Formulario acao={mudarGuia} botao={fechado ? "Mostrar no Início" : "Dispensar"} tipo="discreto"><input type="hidden" name="guia" value={fechado ? "aberto" : "fechado"} /></Formulario>;
