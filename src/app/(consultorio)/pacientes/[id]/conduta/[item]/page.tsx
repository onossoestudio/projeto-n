import { Cabeca } from "@/componentes/Cabeca";
import { notFound } from "next/navigation";
import { Entregar } from "@/componentes/Entregar";
import { EditorConduta } from "@/componentes/EditorConduta";
import { TIPO_CONDUTA, VAZIA, type Prescricao, type TipoConduta } from "@/nucleo/conduta";
import { ficha } from "@/servidor/ficha";
import { item } from "@/servidor/item";
export const metadata = { title: "Prescrição" };
export default async function P({ params }: { params: Promise<{ id: string; item: string }> }) {
  const { id, item: i } = await params, { p, pode, nutri } = await ficha(id);
  if (!pode("planos")) notFound();
  const { versao, ...l } = await item<{ tipo: TipoConduta; titulo: string; conteudo: Prescricao; incluir: boolean }>("conduta", id, i, "tipo, titulo, conteudo, incluir");
  return <><Cabeca sobre={TIPO_CONDUTA[l.tipo]} titulo={p.nome} voltar={[`/pacientes/${id}/${l.tipo === "orientacao" || l.tipo === "meta" ? "orientacoes" : "suplementacao"}`, "Voltar para a lista"]}>{nutri && <Entregar paciente={id} tipo="orientacao" item={i} />}</Cabeca><div className="cartela"><EditorConduta key={i} id={i} versao={versao} editavel={nutri} inicial={{ ...l, conteudo: { ...VAZIA, ...l.conteudo } }} /></div></>;
}
