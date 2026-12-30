import { Scale } from "lucide-react";
import Link from "next/link";
import { dataBR, diaCurto, num } from "@/comum";
import { Cabeca, Vazia } from "@/componentes/Cabeca";
import { METODOS, type Metodo } from "@/nucleo/medidas";
import { avaliacoesLiberadas, inicio } from "@/servidor/paciente";
export const metadata = { title: "Avaliações" };
export default async function P() {
  const i = await inicio(), l = await avaliacoesLiberadas();
  return <><Cabeca titulo="Avaliações" voltar={["/app/acompanhamento", "Voltar para o acompanhamento"]} />
    {l.length ? <><ul className="pilha">{l.map((c) => <li key={c.id}><Link href={`/app/entrega/${c.id}`} className="cartela faixa"><span><b>{dataBR(c.data!)}</b><span className="suave">{[!i.sem_peso && c.medidas?.peso && `${num(c.medidas.peso)} kg`, c.medidas?.c_cintura && `cintura ${num(c.medidas.c_cintura)} cm`, c.gordura && `${num(c.gordura)}% de gordura por ${METODOS[c.metodo as Metodo].toLowerCase()}`].filter(Boolean).join(", ") || `Liberada em ${diaCurto(new Date(c.criado_em))}`}</span></span></Link></li>)}</ul><p><Link className="botao" href="/app/evolucao">Gráficos e comparação</Link></p></>
      : <section className="cartela"><Vazia icone={<Scale size={24} />} titulo="Nenhuma avaliação liberada">Quando {i.profissional} liberar uma avaliação, ela aparece aqui.</Vazia></section>}</>;
}
