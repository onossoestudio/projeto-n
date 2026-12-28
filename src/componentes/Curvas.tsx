import "server-only";
import { dataBR, num } from "@/comum";
import { FONTE_OMS, INDICES, MES, avaliar, diasDeVida, referencias, type Achado, type Indice } from "@/nucleo/crescimento";
import type { Medidas } from "@/nucleo/medidas";
import { Grafico, type Serie } from "./Grafico";

type Ponto = { data: string; medidas: Medidas };
const idade = (m: number) => (m < 24 ? `${num(m, 0)} meses` : `${num(m / 12, 1)} anos`);
export const textoAchado = (a: Achado) => `${a.classe}. Escore z ${num(a.z, 2)}${Math.abs(a.z) <= 3 ? `, percentil ${num(a.percentil, a.percentil < 1 || a.percentil > 99 ? 1 : 0)}` : ""}`;
/** Curvas da OMS com as medidas da criança por cima. */
export function Curvas({ sexo, nascimento, avaliacoes }: { sexo: "feminino" | "masculino" | null; nascimento: string; avaliacoes: Ponto[] }) {
  if (!sexo) return <p className="aviso">Informe o sexo em Dados cadastrais para ver as curvas. A OMS tem uma tabela para cada um.</p>;
  const com = avaliacoes.map((a) => { const dias = diasDeVida(nascimento, a.data); return { ...a, dias, meses: dias / MES, achados: avaliar(sexo, dias, a.medidas) }; }).filter((a) => a.achados.length).sort((a, b) => a.dias - b.dias);
  const ultima = com.at(-1);
  if (!ultima) return <p className="vazio">Registre peso ou altura para ver as curvas. As tabelas da OMS vão até 19 anos.</p>;
  return <>
    <p className="suave">Medida de {dataBR(ultima.data)}, com {idade(ultima.meses)}.</p>
    <div className="rolagem"><table><thead><tr><th>Índice</th><th>Valor</th><th>Escore z</th><th>Percentil</th><th>Classificação</th></tr></thead><tbody>
      {ultima.achados.map((a) => <tr key={a.ind}><td>{INDICES[a.ind].nome}</td><td>{num(a.valor, 1)} {INDICES[a.ind].unidade}</td><td>{num(a.z, 2)}</td><td>{Math.abs(a.z) > 3 ? (a.z > 0 ? "acima de 99,8" : "abaixo de 0,2") : num(a.percentil, 0)}</td><td>{a.classe}</td></tr>)}</tbody></table></div>
    {(Object.keys(INDICES) as Indice[]).map((ind) => {
      const pontos = com.flatMap((a) => { const x = a.achados.find((y) => y.ind === ind); return x ? [{ x: a.meses, y: x.valor, rotulo: dataBR(a.data) }] : []; });
      if (!pontos.length) return null;
      const lado = pontos[0]!.x < 24 ? 3 : 12, bebe = pontos[0]!.x < 61, de = Math.max(0, pontos[0]!.x - lado), ate = Math.min(ind === "peso" ? 60.9 : 228, pontos.at(-1)!.x + lado);
      // Aos 5 anos a OMS troca de tabela; a linha pode ter um pequeno degrau ali.
      const linhas: Serie[] = referencias(ind, sexo, de, ate).map((r) => ({ nome: r.z > 0 ? `+${r.z}` : String(r.z), pontos: r.pontos, estilo: r.z === 0 ? "tracejada" : "fina", semPontos: true }));
      return <Grafico key={ind} titulo={`${INDICES[ind].nome}${bebe && ind === "estatura" ? " (deitado até 2 anos)" : ""}`} unidade={INDICES[ind].unidade} casas={INDICES[ind].casas} eixoX={idade} series={[...linhas, { nome: "", pontos }]} />;
    })}
    <p className="suave pequeno">As linhas são os escores z de -3 a +3; a tracejada é a mediana. Fonte: {FONTE_OMS}. Peso por idade só até 10 anos. Até 2 anos, meça deitado; depois, em pé. Para quem nasceu antes de 37 semanas, corrija a idade antes de interpretar. A classificação é apoio, não diagnóstico.</p></>;
}
