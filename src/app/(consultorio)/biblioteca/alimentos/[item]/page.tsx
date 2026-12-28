import Link from "next/link";
import { EditorAlimento } from "@/componentes/EditoresBiblioteca";
import type { Valores } from "@/nucleo/nutrientes";
import { itemSolto } from "@/servidor/item";
export const metadata = { title: "Alimento" };
export default async function P({ params }: { params: Promise<{ item: string }> }) {
  const { item } = await params;
  const { versao, ...a } = await itemSolto<{ nome: string; grupo: string | null; fonte: string; nutrientes: Valores; medidas: { nome: string; gramas: number }[] }>("alimento", item, "nome, grupo, fonte, nutrientes, medidas");
  return <><p><Link href="/biblioteca/alimentos">Voltar para os alimentos</Link></p><EditorAlimento key={item} id={item} versao={versao} inicial={a} /></>;
}
