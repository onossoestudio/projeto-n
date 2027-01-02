import type { Linha } from "@/nucleo/checkin";
import { Grafico } from "./Grafico";
/** Um gráfico por pergunta que vira número, na escala em que a pessoa respondeu. */
export function EvolucaoRespostas({ linhas }: { linhas: Linha[] }) {
  return <div className="graficos">{linhas.map((l) => <Grafico key={l.id} titulo={l.titulo} unidade={l.unidade} eixo="data" casas={l.marcas ? 0 : 1} marcas={l.marcas} series={[{ nome: "Resposta", pontos: l.pontos }]} />)}</div>;
}
