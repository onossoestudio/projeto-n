import { notFound } from "next/navigation";
import { Cabeca } from "@/componentes/Cabeca";
import { EditorCalculo } from "@/componentes/EditorCalculo";
import { ENTRADAS_PADRAO, type Entradas } from "@/nucleo/energia";
import { ficha } from "@/servidor/ficha";
import { item } from "@/servidor/item";
export const metadata = { title: "Cálculo energético" };
export default async function P({ params }: { params: Promise<{ id: string; item: string }> }) {
  const { id, item: i } = await params, { p, nutri, clinica, pode } = await ficha(id);
  if (!pode("avaliacoes")) notFound();
  const { versao, estado, entradas, ...v } = await item<{ nome: string; data: string; entradas: Entradas; estado: string }>("calculo_energetico", id, i, "nome, data::text, entradas, estado");
  return <><Cabeca sobre={`Cálculo energético${estado === "aprovado" ? ", aprovado" : ""}`} titulo={p.nome} voltar={[`/pacientes/${id}/calculo`, "Voltar para os cálculos"]} /><EditorCalculo key={estado} id={i} inicial={{ ...v, entradas: { ...ENTRADAS_PADRAO, ...entradas } }} versao={versao} estado={estado} nutri={nutri} edita={clinica} paciente={id} /></>;
}
