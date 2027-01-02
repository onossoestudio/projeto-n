"use client";
import { useEffect, useRef, useState } from "react";
import { dataBR, num } from "@/comum";
export type Ponto = { x: number; y: number; rotulo?: string };
export type Serie = { nome: string; pontos: Ponto[]; estilo?: "forte" | "fina" | "tracejada"; semPontos?: boolean };
/** O eixo vai por nome, e não por função, para o desenho ser montado no navegador. Montado em pedaços no servidor, o React criaria estilo dentro da página, que a proteção do site bloqueia. */
const EIXOS = { data: (x: number) => dataBR(new Date(x).toISOString().slice(0, 10)), semanas: (x: number) => `${num(x, 0)} sem`, idade: (m: number) => (m < 24 ? `${num(m, 0)} meses` : `${num(m / 12, 1)} anos`) };
/** Linhas em preto e branco: a diferença entre séries vem do traço e do nome na ponta. */
export function Grafico({ series, titulo, unidade, eixo, casas = 1, marcas: fixas }: { series: Serie[]; titulo: string; unidade: string; eixo: keyof typeof EIXOS; casas?: number; /** Escala fechada, como 0 a 10: o eixo fica nela, e não no que foi respondido. */ marcas?: number[] }) {
  // Desenhado na largura real da tela: a letra fica com 12 px no celular e no computador, em vez de encolher junto com o desenho.
  const caixa = useRef<HTMLElement>(null), [L, medir] = useState(640);
  useEffect(() => {
    const alvo = caixa.current; if (!alvo) return;
    const olho = new ResizeObserver(() => { const w = Math.round(alvo.clientWidth); if (w) medir(Math.max(240, w)); });
    olho.observe(alvo); return () => olho.disconnect();
  }, []);
  const eixoX = EIXOS[eixo], todos = series.flatMap((s) => s.pontos);
  if (todos.length < 2) return null;
  const A = Math.round(Math.min(320, Math.max(200, L * 0.36)) / 8) * 8, e = 40, t = 16, b = 32;
  // Tela estreita com uma linha só: o nome já está no título, e o espaço vai para o desenho.
  const nomes = L >= 480 || series.filter((x) => x.pontos.length).length > 1, d = nomes ? 80 : 16;
  const xs = todos.map((p) => p.x), ys = todos.map((p) => p.y);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), folga = (Math.max(...ys) - Math.min(...ys)) * 0.12 || 1, y0 = fixas ? fixas[0]! : Math.min(...ys) - folga, y1 = fixas ? fixas.at(-1)! : Math.max(...ys) + folga;
  const X = (x: number) => e + ((x - x0) / (x1 - x0 || 1)) * (L - e - d), Y = (y: number) => t + (1 - (y - y0) / (y1 - y0)) * (A - t - b);
  const marcas = fixas ?? [0, 1, 2, 3].map((i) => y0 + ((y1 - y0) * i) / 3);
  return (
    <figure className="grafico" ref={caixa}><figcaption>{titulo}{unidade && <span className="suave"> ({unidade})</span>}</figcaption>
      <svg viewBox={`0 0 ${L} ${A}`} role="img" aria-label={`${titulo}: ${series.filter((s) => s.estilo !== "fina" && !s.semPontos).map((s) => `${s.nome}, ${s.pontos.map((p) => num(p.y, casas)).join(", ")}`).join("; ")}`}>
        {marcas.map((m) => <g key={m}><line x1={e} x2={L - d} y1={Y(m)} y2={Y(m)} className="grade" /><text x={e - 8} y={Y(m) + 4} textAnchor="end">{num(m, casas)}</text></g>)}
        <text x={X(x0)} y={A - 8}>{eixoX(x0)}</text><text x={X(x1)} y={A - 8} textAnchor="end">{eixoX(x1)}</text>
        {series.map((s) => { const u = s.pontos.at(-1); return u && (
          <g key={s.nome} className={s.estilo ?? "forte"}><polyline points={s.pontos.map((p) => `${X(p.x)},${Y(p.y)}`).join(" ")} />
            {s.estilo !== "fina" && !s.semPontos && s.pontos.map((p) => <circle key={p.x} cx={X(p.x)} cy={Y(p.y)} r="4"><title>{`${p.rotulo ?? eixoX(p.x)}: ${num(p.y, casas)} ${unidade}`}</title></circle>)}
            {nomes && <text x={X(u.x) + 8} y={Y(u.y) + 4} className="ponta">{s.nome}</text>}</g>); })}
      </svg></figure>
  );
}
