import { permite } from "@/nucleo/equipe";
import { Layers } from "lucide-react";
import { notFound } from "next/navigation";
import { AcaoItem } from "@/componentes/AcaoItem";
import { Cabeca, Cartao, Fila, Vazia } from "@/componentes/Cabeca";
import { FONTE_GRUPOS } from "@/nucleo/prontos";
import { Prontos } from "@/componentes/Prontos";
import { dados } from "@/servidor/contexto";
export const metadata = { title: "Grupos equivalentes" };
export default async function P() {
  const r = await dados(async (tx, q) => !permite(q, "biblioteca") ? null : { nutri: q.funcao === "nutricionista", l: (await tx.query<{ id: string; nome: string }>("select id, nome from app.grupo_equivalente where arquivado_em is null order by nome")).rows });
  if (!r) notFound();
  const { l, nutri } = r;
  const novo = <AcaoItem tipo="principal" botao="Novo grupo" fazer={{ que: "criar", tabela: "grupo_equivalente", paciente: null, ir: "/biblioteca/equivalentes", campos: { nome: "Novo grupo", itens: [] } }} />;
  return l.length ? <><Cabeca interna titulo="Equivalentes" nota="No plano, abra um alimento e escolha o grupo para oferecer as trocas.">{nutri && <Prontos o="grupo" />}</Cabeca><Fila novo={novo}>{l.map((r) => <Cartao key={r.id} href={`/biblioteca/equivalentes/${r.id}`} titulo={r.nome} acao={<AcaoItem fazer={{ que: "arquivar", tabela: "grupo_equivalente", id: r.id }} botao="Excluir" confirmar="Mover para a lixeira" />} />)}</Fila><p className="suave pequeno">{FONTE_GRUPOS}</p></>
    : <section className="cartela"><Vazia icone={<Layers size={24} />} titulo="Nenhum grupo ainda" acoes={<>{novo}{nutri && <Prontos o="grupo" botao="Trazer os 8 grupos do Guia Alimentar" />}</>}>Junte aqui alimentos que podem trocar de lugar no plano.</Vazia></section>;
}
