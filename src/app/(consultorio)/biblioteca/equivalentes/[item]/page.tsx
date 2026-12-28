import Link from "next/link";
import { EditorGrupo } from "@/componentes/EditoresBiblioteca";
import { despensaDe } from "@/servidor/comidas";
import { dados } from "@/servidor/contexto";
import { itemSolto } from "@/servidor/item";
export const metadata = { title: "Grupo equivalente" };
export default async function P({ params }: { params: Promise<{ item: string }> }) {
  const { item } = await params;
  const { versao, ...g } = await itemSolto<{ nome: string; itens: { id: string; tipo: "alimento" | "receita"; gramas: number; medida: string }[] }>("grupo_equivalente", item, "nome, itens");
  return <><p><Link href="/biblioteca/equivalentes">Voltar para os grupos</Link></p><EditorGrupo key={item} id={item} versao={versao} inicial={g} despensa={await dados((tx) => despensaDe(tx, g.itens))} /></>;
}
