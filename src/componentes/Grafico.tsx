import { dataBR, num } from "@/comum";
export type Ponto = { x: number; y: number; rotulo?: string };
export type Serie = { nome: string; pontos: Ponto[]; estilo?: "forte" | "fina" | "tracejada"; semPontos?: boolean };
/** Linhas em preto e branco: a diferença entre séries vem do traço e do nome na ponta. */
export function Grafico({ series, titulo, unidade, eixoX = (x) => String(x), casas = 1 }: { series: Serie[]; titulo: string; unidade: string; eixoX?: (x: number) => string; casas?: number }) {
  const todos = series.flatMap((s) => s.pontos);
  if (todos.length < 2) return null;
  const L = 640, A = 230, e = 44, d = 84, t = 14, b = 28;
  const xs = todos.map((p) => p.x), ys = todos.map((p) => p.y);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), folga = (Math.max(...ys) - Math.min(...ys)) * 0.12 || 1, y0 = Math.min(...ys) - folga, y1 = Math.max(...ys) + folga;
  const X = (x: number) => e + ((x - x0) / (x1 - x0 || 1)) * (L - e - d), Y = (y: number) => t + (1 - (y - y0) / (y1 - y0)) * (A - t - b);
  const marcas = [0, 1, 2, 3].map((i) => y0 + ((y1 - y0) * i) / 3);
  return (
    <figure className="grafico"><figcaption>{titulo}{unidade && <span className="suave"> ({unidade})</span>}</figcaption>
      <svg viewBox={`0 0 ${L} ${A}`} role="img" aria-label={`${titulo}: ${series.filter((s) => s.estilo !== "fina" && !s.semPontos).map((s) => `${s.nome}, ${s.pontos.map((p) => num(p.y, casas)).join(", ")}`).join("; ")}`}>
        {marcas.map((m) => <g key={m}><line x1={e} x2={L - d} y1={Y(m)} y2={Y(m)} className="grade" /><text x={e - 6} y={Y(m) + 4} textAnchor="end">{num(m, casas)}</text></g>)}
        <text x={X(x0)} y={A - 8}>{eixoX(x0)}</text><text x={X(x1)} y={A - 8} textAnchor="end">{eixoX(x1)}</text>
        {series.map((s) => { const u = s.pontos.at(-1); return u && (
          <g key={s.nome} className={s.estilo ?? "forte"}><polyline points={s.pontos.map((p) => `${X(p.x)},${Y(p.y)}`).join(" ")} />
            {s.estilo !== "fina" && !s.semPontos && s.pontos.map((p) => <circle key={p.x} cx={X(p.x)} cy={Y(p.y)} r="3.5"><title>{`${p.rotulo ?? eixoX(p.x)}: ${num(p.y, casas)} ${unidade}`}</title></circle>)}
            <text x={X(u.x) + 8} y={Y(u.y) + 4} className="ponta">{s.nome}</text></g>); })}
      </svg></figure>
  );
}
export const diaX = (x: number) => dataBR(new Date(x).toISOString().slice(0, 10));
