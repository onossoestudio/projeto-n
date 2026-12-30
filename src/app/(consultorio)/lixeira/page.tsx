import { notFound } from "next/navigation";
import { diaCurto } from "@/comum";
import { Cabeca } from "@/componentes/Cabeca";
import { ListaLixeira } from "@/componentes/ListaLixeira";
import { LIXEIRA, naLixeiraDe, sqlLixeira } from "@/nucleo/lixeira";
import { permite } from "@/nucleo/equipe";
import { dados } from "@/servidor/contexto";
export const metadata = { title: "Lixeira" };
export default async function P() {
  const d = await dados(async (tx, q) => {
    if (!permite(q, "lixeira")) return null;
    const tabelas = naLixeiraDe(q), nutri = q.funcao === "nutricionista";
    await tx.query("select set_config('app.lixeira', 'sim', true)");
    return { nutri, l: tabelas.length ? (await tx.query<{ tabela: string; id: string; titulo: string; paciente: string | null; em: Date }>(sqlLixeira(tabelas))).rows : [] };
  });
  if (!d) notFound();
  return <><Cabeca sobre="Conta" titulo="Lixeira" nota={d.nutri ? "O que você exclui vem para cá e volta com um toque. Nada some sozinho." : "O que foi excluído e você pode devolver ao lugar. Nada some sozinho."} />
    <ListaLixeira itens={d.l.map((x) => { const t = LIXEIRA[x.tabela]!; return { tabela: x.tabela, id: x.id, titulo: x.titulo, dono: x.paciente ?? (x.tabela === "paciente" ? "Fichas arquivadas" : "Do consultório"), rotulo: t.rotulo, icone: t.icone, apaga: d.nutri && !!t.apaga, em: diaCurto(x.em) }; })} /></>;
}
