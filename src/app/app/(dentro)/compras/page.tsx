import { ShoppingBasket } from "lucide-react";
import { Cabeca, Vazia } from "@/componentes/Cabeca";
import { Compras } from "@/componentes/paciente/Compras";
import { paraComprar } from "@/nucleo/coccao";
import { doPaciente, entregue, planosDe } from "@/servidor/paciente";
export const metadata = { title: "Lista de compras" };
export default async function P() {
  const { chave, grupos } = await doPaciente(async (tx) => {
    const { atuais } = await planosDe(tx), m = new Map<string, Map<string, number>>();
    for (const p of atuais) for (const g of (await entregue(tx, p.id))?.compras ?? []) { const x = m.get(g.grupo) ?? new Map<string, number>(); for (const i of g.itens) x.set(i.nome, (x.get(i.nome) ?? 0) + i.gramas); m.set(g.grupo, x); }
    return { chave: atuais.map((p) => p.id.slice(0, 8)).join("-"), grupos: [...m].map(([grupo, i]) => ({ grupo, itens: paraComprar([...i].map(([nome, gramas]) => ({ nome, gramas }))) })) };
  });
  return <><Cabeca titulo="Lista de compras" voltar={["/app/plano", "Voltar para o plano"]} />
    {grupos.length ? <><Compras chave={chave} grupos={grupos} /><p className="suave pequeno">Compre pelo peso cru. O peso pronto é o que vai ao prato, somado pela primeira opção de cada refeição. A conversão é uma estimativa pela tabela TACO e muda com o preparo. Alimento com casca ou osso pede um pouco mais.</p></> : <section className="cartela"><Vazia icone={<ShoppingBasket size={24} />} titulo="Nenhuma lista ainda">A lista vem junto com o próximo plano liberado.</Vazia></section>}</>;
}
