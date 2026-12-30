import { Repeat } from "lucide-react";
import { Cabeca, Vazia } from "@/componentes/Cabeca";
import { Abrir } from "@/componentes/paciente/Abrir";
import { Substituicoes } from "@/componentes/paciente/Substituicoes";
import { FONTE_GRUPOS } from "@/nucleo/prontos";
import { doPaciente, entregue, entregues, inicio } from "@/servidor/paciente";
export const metadata = { title: "Lista de substituição" };
export default async function P() {
  const i = await inicio(), c = await doPaciente(async (tx) => { const e = (await entregues(tx, ["substituicao"]))[0]; return e ? entregue(tx, e.id) : null; });
  return <><Cabeca titulo="Lista de substituição" nota={c?.trocas?.length ? "Troque um alimento por outro do mesmo grupo, na quantidade indicada." : undefined} voltar={["/app/plano", "Voltar para o plano"]} />
    {c?.trocas?.length ? <><Substituicoes grupos={c.trocas.map((g) => ({ ...g, kcal: i.calorias ? g.kcal : null }))} /><p className="acoes"><Abrir url={`/api/app/folha/${c.id}`} nome={c.titulo} /></p><p className="suave pequeno">{FONTE_GRUPOS}</p></>
      : <section className="cartela"><Vazia icone={<Repeat size={24} />} titulo="Nenhuma lista ainda">Ela aparece aqui quando {i.profissional} liberar. As trocas de cada refeição já estão no seu plano.</Vazia></section>}</>;
}
