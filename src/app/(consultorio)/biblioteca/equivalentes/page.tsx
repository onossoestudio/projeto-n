import { Layers } from "lucide-react";
import { notFound } from "next/navigation";
import { AcaoItem } from "@/componentes/AcaoItem";
import { Cartao, Fila, Vazia } from "@/componentes/Cabeca";
import { dados } from "@/servidor/contexto";
export const metadata = { title: "Grupos equivalentes" };
export default async function P() {
  const l = await dados(async (tx, q) => q.funcao === "secretaria" ? null : (await tx.query<{ id: string; nome: string }>("select id, nome from app.grupo_equivalente where arquivado_em is null order by nome")).rows);
  if (!l) notFound();
  const novo = <AcaoItem tipo="principal" botao="Novo grupo" fazer={{ que: "criar", tabela: "grupo_equivalente", paciente: null, ir: "/biblioteca/equivalentes", campos: { nome: "Novo grupo", itens: [] } }} />;
  return l.length ? <Fila novo={novo}>{l.map((r) => <Cartao key={r.id} href={`/biblioteca/equivalentes/${r.id}`} titulo={r.nome} acao={<AcaoItem fazer={{ que: "arquivar", tabela: "grupo_equivalente", id: r.id }} botao="Arquivar" confirmar="Confirmar" />} />)}</Fila>
    : <section className="cartela"><Vazia icone={<Layers size={24} />} titulo="Nenhum grupo ainda" acoes={novo}>Junte aqui alimentos que podem trocar de lugar no plano.</Vazia></section>;
}
