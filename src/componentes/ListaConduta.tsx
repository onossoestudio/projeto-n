import { Lightbulb, Pill } from "lucide-react";
import { notFound } from "next/navigation";
import { TIPO_CONDUTA, VAZIA, linhas, type Prescricao, type TipoConduta } from "@/nucleo/conduta";
import { dados } from "@/servidor/contexto";
import { ficha } from "@/servidor/ficha";
import { AcaoItem } from "./AcaoItem";
import { Cabeca, Cartao, Fila, Mais, Vazia } from "./Cabeca";
import { BotaoJanela } from "./Janela";
type L = { id: string; tipo: TipoConduta; titulo: string; conteudo: Prescricao; incluir: boolean };
type M = { id: string; tipo: TipoConduta; nome: string; conteudo: { texto?: string; prescricao?: Partial<Prescricao> } };
const CARA = { suplementacao: { nome: "Suplementação", novo: "Nova prescrição", tipos: ["suplemento", "manipulado", "fitoterapico"], vazia: "Nenhuma prescrição ainda", texto: "Suplementos, manipulados e fitoterápicos, com dose, horário e duração." }, orientacoes: { nome: "Orientações", novo: "Nova orientação", tipos: ["orientacao", "meta"], vazia: "Nenhuma orientação ainda", texto: "Orientações em texto e metas combinadas com a pessoa. Podem sair junto com o plano." } } as const;
export async function ListaConduta({ paciente, qual }: { paciente: string; qual: keyof typeof CARA }) {
  const { p, pode, nutri } = await ficha(paciente), cara = CARA[qual], tipos = [...cara.tipos] as TipoConduta[];
  if (!pode("planos")) notFound();
  const d = await dados(async (tx) => ({
    itens: (await tx.query<L>("select id, tipo, titulo, conteudo, incluir from app.conduta where paciente_id = $1 and tipo = any($2) and arquivado_em is null order by criado_em desc", [paciente, tipos])).rows,
    modelos: (await tx.query<M>("select id, tipo, nome, conteudo from app.modelo where tipo = any($1) and arquivado_em is null order by tipo, nome", [tipos])).rows,
  }));
  const criar = (tipo: TipoConduta, titulo: string, conteudo: Prescricao, chave: string) => <AcaoItem key={chave} fazer={{ que: "criar", tabela: "conduta", paciente, campos: { tipo, titulo, conteudo, incluir: true }, ir: `/pacientes/${paciente}/conduta` }} botao={titulo} />;
  const novo = (classe: string) => nutri && <BotaoJanela botao={<>{Mais}{cara.novo}</>} classe={classe} sobre={cara.nome} titulo={cara.novo}><p className="suave">O que você quer criar?</p><div className="acoes">{tipos.map((t) => criar(t, TIPO_CONDUTA[t], VAZIA, t))}</div></BotaoJanela>;
  const modelo = nutri && d.modelos.length > 0 && <BotaoJanela botao="Usar modelo" classe="botao discreto" sobre={cara.nome} titulo="Modelos da biblioteca"><div className="acoes">{d.modelos.map((m) => criar(m.tipo, m.nome, { ...VAZIA, ...m.conteudo.prescricao, ...(m.tipo === "orientacao" && { texto: m.conteudo.texto ?? "" }) }, m.id))}</div></BotaoJanela>;
  return <><Cabeca sobre={cara.nome} titulo={p.nome}>{nutri && d.itens.some((c) => c.incluir) && <><a className="botao discreto" href={`/api/folha/conduta/${paciente}`} target="_blank" rel="noreferrer" title="Prescrições, orientações e metas que saem no PDF">Gerar PDF</a><a className="botao discreto" href={`/api/folha/conduta/${paciente}?formato=word`}>Word</a></>}{d.itens.length > 0 && modelo}</Cabeca>
    {d.itens.length ? <Fila novo={novo("")}>{d.itens.map((c) => <Cartao key={c.id} href={`/pacientes/${paciente}/conduta/${c.id}`} sobre={TIPO_CONDUTA[c.tipo]} titulo={c.titulo} acao={nutri && <AcaoItem fazer={{ que: "arquivar", tabela: "conduta", id: c.id }} botao="Excluir" confirmar="Mover para a lixeira" />}>{linhas(c.tipo, { ...VAZIA, ...c.conteudo }).slice(0, 2).join(". ").slice(0, 140) || "Em branco"}{!c.incluir && ". Fora do PDF"}</Cartao>)}</Fila>
      : <section className="cartela"><Vazia icone={qual === "orientacoes" ? <Lightbulb size={24} /> : <Pill size={24} />} titulo={cara.vazia} acoes={<>{novo("botao")}{modelo}</>}>{cara.texto}</Vazia></section>}</>;
}
