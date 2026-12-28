import { ShoppingBasket } from "lucide-react";
import { Cabeca, Vazia } from "@/componentes/Cabeca";
import { Compras } from "@/componentes/paciente/Compras";
import { doPaciente, entregue, planosDe, type Compra } from "@/servidor/paciente";
export const metadata = { title: "Compras" };
export default async function P() {
  const { chave, grupos } = await doPaciente(async (tx) => {
    const { atuais } = await planosDe(tx), m = new Map<string, Map<string, number>>();
    for (const p of atuais) for (const g of (await entregue(tx, p.id))?.compras ?? []) { const x = m.get(g.grupo) ?? new Map<string, number>(); for (const i of g.itens) x.set(i.nome, (x.get(i.nome) ?? 0) + i.gramas); m.set(g.grupo, x); }
    return { chave: atuais.map((p) => p.id.slice(0, 8)).join("-"), grupos: [...m].map(([grupo, i]): Compra => ({ grupo, itens: [...i].map(([nome, gramas]) => ({ nome, gramas })) })) };
  });
  return <><Cabeca titulo="Compras" voltar={["/app/plano", "Voltar para o plano"]} />
    {grupos.length ? <><Compras chave={chave} grupos={grupos} /><p className="suave pequeno">Peso pronto para consumo, pela primeira opção de cada refeição. Alimento cru ou com casca pede compra maior.</p></> : <section className="cartela"><Vazia icone={<ShoppingBasket size={22} />} titulo="Nenhuma lista ainda">A lista vem junto com o próximo plano liberado.</Vazia></section>}</>;
}
