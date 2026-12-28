import { Scale } from "lucide-react";
import Link from "next/link";
import { dataBR, diaCurto, num } from "@/comum";
import { Vazia } from "@/componentes/Cabeca";
import { Grafico, diaX, type Ponto } from "@/componentes/Grafico";
import { METODOS, type Metodo } from "@/nucleo/medidas";
import { doPaciente, entregue, entregues, inicio, type Conteudo } from "@/servidor/paciente";
export const metadata = { title: "Evolução" };
export default async function P() {
  const i = await inicio();
  const l = await doPaciente(async (tx) => { const r: { id: string; c: Conteudo }[] = []; for (const e of (await entregues(tx, ["avaliacao"])).slice(0, 24)) { const c = await entregue(tx, e.id); if (c?.data) r.push({ id: e.id, c }); } return r.sort((a, b) => b.c.data!.localeCompare(a.c.data!)); });
  const serie = (f: (c: Conteudo) => number | null | undefined): Ponto[] => l.flatMap(({ c }) => { const y = f(c); return y ? [{ x: Date.parse(`${c.data}T12:00:00Z`), y, rotulo: dataBR(c.data!) }] : []; }).reverse();
  // Peso some também das entregas antigas quando a pessoa combina não falar dele. Gordura só se compara pelo mesmo método.
  const metodo = l[0]?.c.metodo;
  return <><header className="pac-ola"><h1>Evolução</h1></header>
    {l.length ? <><section className="cartela graficos">{!i.sem_peso && <Grafico titulo="Peso" unidade="kg" series={[{ nome: "Peso", pontos: serie((c) => c.medidas?.peso) }]} eixoX={diaX} />}
        <Grafico titulo="Cintura" unidade="cm" series={[{ nome: "Cintura", pontos: serie((c) => c.medidas?.c_cintura) }]} eixoX={diaX} />
        <Grafico titulo="Gordura corporal" unidade="%" series={[{ nome: "Gordura", pontos: serie((c) => (c.metodo === metodo ? c.gordura : null)) }]} eixoX={diaX} />
        {l.length < 2 && <p className="suave">O gráfico aparece a partir da segunda avaliação.</p>}</section>
      <ul className="pilha">{l.map(({ id, c }) => <li key={id}><Link href={`/app/entrega/${id}`} className="cartela faixa"><span><b>{dataBR(c.data!)}</b><span className="suave">{[!i.sem_peso && c.medidas?.peso && `${num(c.medidas.peso)} kg`, c.medidas?.c_cintura && `cintura ${num(c.medidas.c_cintura)} cm`, c.gordura && `${num(c.gordura)}% de gordura por ${METODOS[c.metodo as Metodo].toLowerCase()}`].filter(Boolean).join(", ") || `Liberada em ${diaCurto(new Date(c.criado_em))}`}</span></span></Link></li>)}</ul></>
      : <section className="cartela"><Vazia icone={<Scale size={22} />} titulo="Nenhuma avaliação liberada">Quando {i.profissional} liberar uma avaliação, ela aparece aqui.</Vazia></section>}</>;
}
