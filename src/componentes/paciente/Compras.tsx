"use client";
import { useEffect, useState } from "react";
import { num } from "@/comum";
import type { ItemCompra } from "@/nucleo/coccao";
type G = { grupo: string; itens: ItemCompra[] };
const peso = (g: number) => (g >= 1000 ? `${num(g / 1000, 1)} kg` : `${num(g, 0)} g`);
/** O que já foi para o carrinho fica só neste aparelho. */
export function Compras({ chave, grupos }: { chave: string; grupos: G[] }) {
  const [mes, setMes] = useState(false), [feitos, setFeitos] = useState<string[]>([]);
  useEffect(() => { try { setFeitos(JSON.parse(localStorage.getItem(`compras-${chave}`) ?? "[]") as string[]); } catch { /* começa do zero */ } }, [chave]);
  const vezes = mes ? 30 / 7 : 1;
  const guardar = (l: string[]) => { setFeitos(l); try { localStorage.setItem(`compras-${chave}`, JSON.stringify(l)); } catch { /* segue sem guardar */ } };
  return <><div className="alternar largo" role="group" aria-label="Período"><button type="button" aria-pressed={!mes} onClick={() => setMes(false)}>Semana</button><button type="button" aria-pressed={mes} onClick={() => setMes(true)}>Mês</button></div>
    <div className="pilha">{grupos.map((g) => <section key={g.grupo} className="cartela"><h2>{g.grupo}</h2><ul className="compras">{g.itens.map((i) => <li key={i.nome}><label className="marcar"><input type="checkbox" checked={feitos.includes(i.nome)} onChange={(e) => guardar(e.target.checked ? [...feitos, i.nome] : feitos.filter((x) => x !== i.nome))} /><span>{i.nome}{i.pronto !== null && <small>Pronto: {peso(i.pronto * vezes)}</small>}</span><span className="numero compra-peso"><b>{peso(i.cru * vezes)}</b>{i.pronto !== null && <small>cru</small>}</span></label></li>)}</ul></section>)}</div>
    {feitos.length > 0 && <p><button type="button" className="botao discreto" onClick={() => guardar([])}>Desmarcar tudo</button></p>}</>;
}
