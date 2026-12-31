import { permite } from "@/nucleo/equipe";
import { Utensils } from "lucide-react";
import { notFound } from "next/navigation";
import { AcaoItem } from "@/componentes/AcaoItem";
import { Cabeca, Cartao, Fila, Vazia } from "@/componentes/Cabeca";
import { Prontos } from "@/componentes/Prontos";
import { dados } from "@/servidor/contexto";
export const metadata = { title: "Receitas" };
export default async function P() {
  const r = await dados(async (tx, q) => !permite(q, "biblioteca") ? null : { nutri: q.funcao === "nutricionista", l: (await tx.query<{ id: string; nome: string }>("select id, nome from app.receita where arquivado_em is null order by nome")).rows });
  if (!r) notFound();
  const { l, nutri } = r;
  const novo = <AcaoItem tipo="principal" botao="Nova receita" fazer={{ que: "criar", tabela: "receita", paciente: null, ir: "/biblioteca/receitas", campos: { nome: "Nova receita", rendimento: 1, porcao: null, preparo: "", tags: [], ingredientes: [] } }} />;
  return l.length ? <><Cabeca interna titulo="Receitas" nota="Entram no plano como um alimento, com os nutrientes somados.">{nutri && <Prontos o="receita" />}</Cabeca><Fila novo={novo}>{l.map((r) => <Cartao key={r.id} href={`/biblioteca/receitas/${r.id}`} titulo={r.nome} acao={<AcaoItem fazer={{ que: "arquivar", tabela: "receita", id: r.id }} botao="Excluir" confirmar="Mover para a lixeira" />} />)}</Fila></>
    : <section className="cartela"><Vazia icone={<Utensils size={24} />} titulo="Nenhuma receita ainda" acoes={<>{novo}{nutri && <Prontos o="receita" />}</>}>Monte uma vez e use em qualquer plano. Os nutrientes saem dos ingredientes.</Vazia></section>;
}
