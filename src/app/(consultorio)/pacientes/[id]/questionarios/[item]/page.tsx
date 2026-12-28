import { Cabeca } from "@/componentes/Cabeca";
import { EditorRespostas } from "@/componentes/EditorRespostas";
import { dataBR } from "@/comum";
import { item } from "@/servidor/item";
import { ficha } from "@/servidor/ficha";
import type { Pergunta, Respostas } from "@/nucleo/formulario";
export const metadata = { title: "Questionário" };
type L = { tipo: "anamnese" | "questionario"; titulo: string; data: string; perguntas: Pergunta[]; respostas: Respostas; resultado: unknown };
export default async function P({ params }: { params: Promise<{ id: string; item: string }> }) {
  const { id, item: i } = await params, { nutri } = await ficha(id);
  const l = await item<L>("formulario", id, i, "tipo, titulo, data::text, perguntas, respostas, resultado");
  const { versao, resultado, ...v } = l, an = v.tipo === "anamnese", voltar = `/pacientes/${id}/${an ? "anamnese" : "questionarios"}`;
  return <><Cabeca sobre={`${an ? "Anamnese" : "Questionário"} de ${dataBR(v.data)}`} titulo={v.titulo} voltar={[voltar, "Voltar para a lista"]} />
    <EditorRespostas id={i} inicial={{ ...v, tipo: an ? "anamnese" : "questionario" }} versao={versao} editavel={nutri} voltar={voltar} /></>;
}
