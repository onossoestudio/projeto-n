"use client";
import { useState } from "react";
import { num, reais } from "@/comum";
export type MesDoAno = { nome: string; recebido: number; despesas: number };
const curto = (v: number) => `R$ ${v >= 1000 ? `${num(v / 1000, 1)} mil` : num(v, 0)}`;
/** Teto redondo para o eixo: 1, 2, 2,5 ou 5 vezes uma potência de dez. */
const teto = (v: number) => { const p = 10 ** Math.floor(Math.log10(v)); return [1, 2, 2.5, 5, 10].map((k) => k * p).find((x) => x >= v)!; };
/** Barra com o topo arredondado e a base reta. */
const barra = (x: number, y: number, l: number, a: number) => { const r = Math.min(4, a, l / 2); return `M${x},${y + a}V${y + r}Q${x},${y} ${x + r},${y}H${x + l - r}Q${x + l},${y} ${x + l},${y + r}V${y + a}Z`; };
/** Duas barras por mês. Recebido é cheio, despesa é só contorno: a diferença não depende de cor. */
export function GraficoAno({ meses, ano }: { meses: MesDoAno[]; ano: number }) {
  const [aqui, setAqui] = useState<number | null>(null), maior = Math.max(...meses.flatMap((m) => [m.recebido, m.despesas]));
  if (!(maior > 0)) return <p className="vazio">Nenhum pagamento em {ano}.</p>;
  const L = 640, A = 220, e = 72, t = 12, b = 26, topo = teto(maior), passo = (L - e) / 12, l = 15, Y = (v: number) => t + (1 - v / topo) * (A - t - b);
  const m = aqui === null ? null : meses[aqui]!;
  return <figure className="grafico ano">
    <p className="legenda"><span><svg viewBox="0 0 12 12" aria-hidden><rect width="12" height="12" rx="3" className="solida" /></svg>Recebido</span><span><svg viewBox="0 0 12 12" aria-hidden><rect x="1" y="1" width="10" height="10" rx="2" className="vazada" /></svg>Despesas</span>
      <span className="leitura" aria-live="polite">{m ? <>{m.nome}: <span className="numero">{reais(m.recebido)}</span> recebidos, <span className="numero">{reais(m.despesas)}</span> de despesas</> : "Toque em um mês para ver os valores."}</span></p>
    <svg viewBox={`0 0 ${L} ${A}`} role="group" aria-label={`Recebido e despesas por mês em ${ano}`} onMouseLeave={() => setAqui(null)}>
      {[0, 0.5, 1].map((k) => <g key={k}><line x1={e} x2={L} y1={Y(topo * k)} y2={Y(topo * k)} className="grade" /><text className="numero" x={e - 6} y={Y(topo * k) + 4} textAnchor="end">{curto(topo * k)}</text></g>)}
      {meses.map((x, i) => { const c = e + passo * i + passo / 2; return <g key={x.nome} tabIndex={0} role="img" aria-label={`${x.nome}: ${reais(x.recebido)} recebidos, ${reais(x.despesas)} de despesas`} onFocus={() => setAqui(i)} onMouseEnter={() => setAqui(i)} onClick={() => setAqui(i)}>
        <rect x={e + passo * i} y={0} width={passo} height={A} className={aqui === i ? "alvo aqui" : "alvo"} />
        {x.recebido > 0 && <path d={barra(c - l - 1, Y(x.recebido), l, Y(0) - Y(x.recebido))} className="solida" />}
        {x.despesas > 0 && <path d={barra(c + 1.75, Y(x.despesas) + 0.75, l - 1.5, Math.max(0.5, Y(0) - Y(x.despesas) - 0.75))} className="vazada" />}
        <text x={c} y={A - 8} textAnchor="middle">{x.nome.slice(0, 3)}</text></g>; })}
    </svg></figure>;
}
export function PorCategoria({ lista }: { lista: { nome: string; total: number }[] }) {
  const soma = lista.reduce((s, c) => s + c.total, 0), maior = Math.max(...lista.map((c) => c.total));
  return <ul className="lista categorias">{lista.map((c) => <li key={c.nome}><div className="linha"><span>{c.nome}</span><span><span className="numero">{reais(c.total)}</span><span className="suave">, {c.total / soma < 0.01 ? "menos de 1" : num((c.total / soma) * 100, 0)}%</span></span></div>
    <svg viewBox="0 0 100 2" preserveAspectRatio="none" aria-hidden><rect width="100" height="2" className="trilha" /><rect width={(c.total / maior) * 100} height="2" className="solida" /></svg></li>)}</ul>;
}
