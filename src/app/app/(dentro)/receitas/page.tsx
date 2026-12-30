import { ChefHat } from "lucide-react";
import Link from "next/link";
import { Cabeca, Vazia } from "@/componentes/Cabeca";
import { doPaciente, entregues, inicio } from "@/servidor/paciente";
export const metadata = { title: "Receitas" };
export default async function P() {
  const l = await doPaciente((tx) => entregues(tx, ["receita"])), i = await inicio();
  return <><Cabeca titulo="Receitas" voltar={["/app/acompanhamento", "Voltar para o acompanhamento"]} />{l.length ? <ul className="pilha">{l.map((e) => <li key={e.id}><Link className="cartela faixa" href={`/app/entrega/${e.id}`}><b>{e.titulo}</b></Link></li>)}</ul> : <section className="cartela"><Vazia icone={<ChefHat size={24} />} titulo="Nenhuma receita ainda">As receitas que {i.profissional} enviar ficam aqui.</Vazia></section>}</>;
}
