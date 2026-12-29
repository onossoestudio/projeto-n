import { notFound } from "next/navigation";
import { diaCurto } from "@/comum";
import { Cabeca } from "@/componentes/Cabeca";
import { ListaLixeira } from "@/componentes/ListaLixeira";
import { LIXEIRA, SQL_LIXEIRA } from "@/nucleo/lixeira";
import { dados } from "@/servidor/contexto";
export const metadata = { title: "Lixeira" };
export default async function P() {
  const l = await dados(async (tx, q) => {
    if (q.funcao !== "nutricionista") return null;
    await tx.query("select set_config('app.lixeira', 'sim', true)");
    return (await tx.query<{ tabela: string; id: string; titulo: string; paciente: string | null; em: Date }>(SQL_LIXEIRA)).rows;
  });
  if (!l) notFound();
  return <><Cabeca sobre="Conta" titulo="Lixeira" nota="O que você exclui vem para cá e volta com um toque. Nada some sozinho." />
    <ListaLixeira itens={l.map((x) => { const d = LIXEIRA[x.tabela]!; return { tabela: x.tabela, id: x.id, titulo: x.titulo, dono: x.paciente ?? (x.tabela === "paciente" ? "Fichas arquivadas" : "Do consultório"), rotulo: d.rotulo, icone: d.icone, apaga: !!d.apaga, em: diaCurto(x.em) }; })} /></>;
}
