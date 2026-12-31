import { notFound } from "next/navigation";
import { diaCurto } from "@/comum";
import { Cabeca } from "@/componentes/Cabeca";
import { ListaLixeira } from "@/componentes/ListaLixeira";
import { DIAS_NA_LIXEIRA, LIXEIRA, naLixeiraDe, sqlLixeira } from "@/nucleo/lixeira";
import { permite } from "@/nucleo/equipe";
import { dados } from "@/servidor/contexto";
export const metadata = { title: "Lixeira" };
export default async function P() {
  const d = await dados(async (tx, q) => {
    if (!permite(q, "lixeira")) return null;
    const tabelas = naLixeiraDe(q), nutri = q.funcao === "nutricionista";
    await tx.query("select set_config('app.lixeira', 'sim', true)");
    const vazias = nutri ? new Set((await tx.query<{ id: string }>("select app.pacientes_sem_registro() id")).rows.map((x) => x.id)) : new Set<string>();
    const uso = new Set((await tx.query<{ id: string }>("select app.lixeira_em_uso() id")).rows.map((x) => x.id));
    return { nutri, vazias, uso, l: tabelas.length ? (await tx.query<{ tabela: string; id: string; titulo: string; paciente: string | null; em: Date }>(sqlLixeira(tabelas))).rows : [] };
  });
  if (!d) notFound();
  return <><Cabeca sobre="Conta" titulo="Lixeira" nota={d.nutri ? "O que você exclui vem para cá e volta com um toque. Depois de 30 dias, sai de vez." : "O que foi excluído e você pode devolver ao lugar. Depois de 30 dias, sai de vez."} />
    <ListaLixeira nutri={d.nutri} itens={d.l.map((x) => { const t = LIXEIRA[x.tabela]!, clinico = !!t.clinico || (x.tabela === "paciente" && !d.vazias.has(x.id)); return { tabela: x.tabela, id: x.id, titulo: x.titulo, dono: x.paciente ?? (x.tabela === "paciente" ? "Pacientes" : "Do consultório"), rotulo: t.rotulo, icone: t.icone, clinico, uso: d.uso.has(x.id), dias: clinico ? null : Math.max(0, Math.ceil(DIAS_NA_LIXEIRA - (Date.now() - x.em.getTime()) / 864e5)), em: diaCurto(x.em) }; })} /></>;
}
