import { Calculator, Plus } from "lucide-react";
import { notFound } from "next/navigation";
import { dataBR, num } from "@/comum";
import { AcaoItem } from "@/componentes/AcaoItem";
import { Cabeca, Cartao, Fila, Vazia } from "@/componentes/Cabeca";
import { Formulario } from "@/componentes/Formulario";
import { Novo } from "@/componentes/Novo";
import type { Resultado } from "@/nucleo/energia";
import { novoPlano } from "@/servidor/acoes-plano";
import { dados } from "@/servidor/contexto";
import { ficha } from "@/servidor/ficha";
export const metadata = { title: "Cálculo energético" };
export default async function P({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, { p, pode, clinica } = await ficha(id);
  if (!pode("avaliacoes")) notFound();
  const l = await dados(async (tx) => (await tx.query<{ id: string; nome: string; data: string; estado: string; resultado: Resultado }>("select id, nome, data::text, estado, resultado from app.calculo_energetico where paciente_id = $1 and arquivado_em is null order by data desc, criado_em desc", [id])).rows);
  const novo = clinica && <Novo paciente={id} que="calculo" botao="Novo cálculo" icone={<Plus size={20} aria-hidden />} />;
  return <><Cabeca sobre="Cálculo energético" titulo={p.nome} />
    {l.length ? <Fila novo={novo}>{l.map((c) => <Cartao key={c.id} href={`/pacientes/${id}/calculo/${c.id}`} sobre={`${dataBR(c.data)}. ${c.estado === "aprovado" ? "Aprovado" : "Rascunho"}`} titulo={c.nome}
        acao={clinica && <span className="acoes">{pode("planos") && c.resultado.meta && <Formulario acao={novoPlano} botao="Usar no plano" tipo="discreto"><input type="hidden" name="paciente" value={id} /><input type="hidden" name="calculo" value={c.id} /></Formulario>}{c.estado === "rascunho" && <AcaoItem fazer={{ que: "arquivar", tabela: "calculo_energetico", id: c.id }} botao="Excluir" confirmar="Mover para a lixeira" />}</span>}>
        {c.resultado.meta ? <><span className="numerao">{num(c.resultado.meta, 0)} <small>kcal por dia</small></span>{c.resultado.total !== null && `Gasto total ${num(c.resultado.total, 0)}`}{c.resultado.basal !== null && `, basal ${num(c.resultado.basal, 0)}`}</> : "Faltam dados"}</Cartao>)}</Fila>
      : <section className="cartela"><Vazia icone={<Calculator size={24} />} titulo="Nenhum cálculo ainda" acoes={novo}>Peso, altura e massa magra vêm da última avaliação. A meta segue para o plano.</Vazia></section>}</>;
}
