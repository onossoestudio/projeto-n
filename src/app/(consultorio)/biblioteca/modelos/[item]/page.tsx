import { Cabeca } from "@/componentes/Cabeca";
import { EditorModelo } from "@/componentes/EditoresBiblioteca";
import { TIPO_MODELO, type TipoModelo } from "@/nucleo/biblioteca";
import { acesso } from "@/servidor/contexto";
import { itemSolto } from "@/servidor/item";
export const metadata = { title: "Modelo" };
export default async function P({ params }: { params: Promise<{ item: string }> }) {
  const { item } = await params, { funcao } = await acesso();
  const { versao, ...m } = await itemSolto<{ tipo: TipoModelo; nome: string; perfil: string | null; instrucoes: string | null; conteudo: Record<string, unknown> }>("modelo", item, "tipo, nome, perfil, instrucoes, conteudo");
  return <><Cabeca interna sobre="Modelo" titulo={TIPO_MODELO[m.tipo]} voltar={[`/biblioteca/tipo/${["manipulado", "fitoterapico"].includes(m.tipo) ? "suplemento" : m.tipo}`, "Voltar para a lista"]} /><div className="cartela"><EditorModelo key={item} id={item} versao={versao} inicial={m} editavel={funcao === "nutricionista"} /></div></>;
}
