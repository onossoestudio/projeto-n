import { Utensils } from "lucide-react";
import { notFound } from "next/navigation";
import { AcaoItem } from "@/componentes/AcaoItem";
import { Cartao, Fila, Vazia } from "@/componentes/Cabeca";
import { dados } from "@/servidor/contexto";
export const metadata = { title: "Receitas" };
export default async function P() {
  const l = await dados(async (tx, q) => q.funcao === "secretaria" ? null : (await tx.query<{ id: string; nome: string }>("select id, nome from app.receita where arquivado_em is null order by nome")).rows);
  if (!l) notFound();
  const novo = <AcaoItem tipo="principal" botao="Nova receita" fazer={{ que: "criar", tabela: "receita", paciente: null, ir: "/biblioteca/receitas", campos: { nome: "Nova receita", rendimento: 1, porcao: null, preparo: "", tags: [], ingredientes: [] } }} />;
  return l.length ? <Fila novo={novo}>{l.map((r) => <Cartao key={r.id} href={`/biblioteca/receitas/${r.id}`} titulo={r.nome} acao={<AcaoItem fazer={{ que: "arquivar", tabela: "receita", id: r.id }} botao="Arquivar" confirmar="Confirmar" />} />)}</Fila>
    : <section className="cartela"><Vazia icone={<Utensils size={22} />} titulo="Nenhuma receita ainda" acoes={novo}>Monte uma vez e use em qualquer plano. Os nutrientes saem dos ingredientes.</Vazia></section>;
}
