import { notFound } from "next/navigation";
import { Cabeca } from "@/componentes/Cabeca";
import { EditorColeta } from "@/componentes/EditorColeta";
import type { Resultado } from "@/nucleo/exames";
import { ficha } from "@/servidor/ficha";
import { item } from "@/servidor/item";
export const metadata = { title: "Exames" };
export default async function P({ params }: { params: Promise<{ id: string; item: string }> }) {
  const { id, item: i } = await params, { p, nutri, clinica, pode } = await ficha(id);
  if (!pode("exames")) notFound();
  const { versao, estado, origem, ...v } = await item<{ data: string; laboratorio: string | null; resultados: Resultado[]; estado: string; origem: string }>("coleta", id, i, "data::text, laboratorio, resultados, estado, origem");
  return <><Cabeca sobre="Coleta de exames" titulo={p.nome} voltar={[`/pacientes/${id}/exames?coleta=${i}`, "Voltar para os exames"]} />{origem === "documento" && estado === "rascunho" && <p className="aviso">Valores lidos de um documento. Compare cada um com o laudo antes de marcar como revisada.</p>}<div className="cartela"><EditorColeta key={estado} id={i} inicial={v} versao={versao} estado={estado} nutri={nutri} edita={clinica} /></div></>;
}
