import Link from "next/link";
import { EditorReceita } from "@/componentes/EditoresBiblioteca";
import { despensaDe } from "@/servidor/comidas";
import { dados } from "@/servidor/contexto";
import { itemSolto } from "@/servidor/item";
export const metadata = { title: "Receita" };
export default async function P({ params }: { params: Promise<{ item: string }> }) {
  const { item } = await params;
  const { versao, rendimento, ...r } = await itemSolto<{ nome: string; rendimento: string; porcao: string | null; preparo: string; tags: string[]; ingredientes: { id: string; gramas: number; medida: string }[] }>("receita", item, "nome, rendimento, porcao, preparo, tags, ingredientes");
  const d = await dados((tx) => despensaDe(tx, r.ingredientes.map((i) => ({ tipo: "alimento", id: i.id }))));
  return <><p><Link href="/biblioteca/receitas">Voltar para as receitas</Link></p><EditorReceita key={item} id={item} versao={versao} inicial={{ ...r, rendimento: Number(rendimento) }} despensa={d} /></>;
}
