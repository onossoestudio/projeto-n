import { ClipboardList } from "lucide-react";
import Link from "next/link";
import { diaCurto } from "@/comum";
import { Cabeca, Vazia } from "@/componentes/Cabeca";
import { doPaciente, entregues, inicio } from "@/servidor/paciente";
export const metadata = { title: "Prescrições" };
export default async function P() {
  const l = await doPaciente((tx) => entregues(tx, ["orientacao"])), i = await inicio();
  return <><Cabeca titulo="Prescrições" voltar={["/app/acompanhamento", "Voltar para o acompanhamento"]} />{l.length ? <ul className="pilha">{l.map((e) => <li key={e.id}><Link className="cartela faixa" href={`/app/entrega/${e.id}`}><span><b>{e.titulo}</b><span className="suave">{diaCurto(e.criado_em)}</span></span></Link></li>)}</ul>
    : <section className="cartela"><Vazia icone={<ClipboardList size={24} />} titulo="Nenhuma prescrição ainda">Orientações e suplementos que {i.profissional} liberar ficam aqui.</Vazia></section>}</>;
}
