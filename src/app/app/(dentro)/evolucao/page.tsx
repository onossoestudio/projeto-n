import { LineChart } from "lucide-react";
import { dataBR } from "@/comum";
import { Cabeca, Vazia } from "@/componentes/Cabeca";
import { Grafico, type Ponto } from "@/componentes/Grafico";
import { Comparar } from "@/componentes/paciente/Comparar";
import { jeito, montarMeses, montarQuadro, type Avaliada, type MesDoDiario } from "@/nucleo/evolucao";
import { CAMPOS } from "@/nucleo/medidas";
import { CAMPOS_DE_PESO } from "@/servidor/folhas";
import { avaliacoesLiberadas, doPaciente, inicio, type Conteudo } from "@/servidor/paciente";
export const metadata = { title: "Gráficos e comparação" };
export default async function P() {
  const i = await inicio(), l = await avaliacoesLiberadas(), diario = await doPaciente(async (tx) => (await tx.query<MesDoDiario>("select * from app.pac_meses()")).rows);
  const serie = (f: (c: Conteudo) => number | null | undefined): Ponto[] => l.flatMap((c) => { const y = f(c); return y ? [{ x: Date.parse(`${c.data}T12:00:00Z`), y, rotulo: dataBR(c.data!) }] : []; }).reverse();
  // Peso some também das entregas antigas quando a pessoa combina não falar dele. Gordura só se compara pelo mesmo método.
  const como = l[0] && jeito(l[0] as Avaliada), antigas = [...l].reverse() as Avaliada[];
  const quadro = montarQuadro(antigas, CAMPOS, i.sem_peso ? CAMPOS_DE_PESO : []), meses = montarMeses(quadro.datas, diario);
  return <><Cabeca titulo="Gráficos e comparação" voltar={["/app/acompanhamento", "Voltar para o acompanhamento"]} />
    {l.length > 0 && <section className="cartela graficos">{!i.sem_peso && <Grafico titulo="Peso" unidade="kg" series={[{ nome: "Peso", pontos: serie((c) => c.medidas?.peso) }]} eixo="data" />}
      <Grafico titulo="Cintura" unidade="cm" series={[{ nome: "Cintura", pontos: serie((c) => c.medidas?.c_cintura) }]} eixo="data" />
      <Grafico titulo="Gordura corporal" unidade="%" series={[{ nome: "Gordura", pontos: serie((c) => (como && jeito(c as Avaliada) === como ? c.gordura : null)) }]} eixo="data" />
      {l.length < 2 && <p className="suave">O gráfico aparece a partir da segunda avaliação.</p>}</section>}
    {(l.length > 1 || meses.length > 1) && <Comparar quadro={quadro} meses={meses} />}
    {!l.length && meses.length < 2 && <section className="cartela"><Vazia icone={<LineChart size={24} />} titulo="Ainda não há o que comparar">Os gráficos começam na primeira avaliação que {i.profissional} liberar. A comparação entre meses começa no seu segundo mês de diário.</Vazia></section>}</>;
}
