import { ListChecks, NotebookPen } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { dataBR } from "@/comum";
import { faltando, type Pergunta, type Respostas } from "@/nucleo/formulario";
import { pedeAtencao } from "@/nucleo/questionarios";
import { novo } from "@/servidor/acoes-ficha";
import { dados } from "@/servidor/contexto";
import { ficha } from "@/servidor/ficha";
import { AcaoItem } from "./AcaoItem";
import { Cabeca, Cartao, Fila, Mais, Vazia } from "./Cabeca";
import { Formulario } from "./Formulario";
import { BotaoJanela } from "./Janela";

type L = { id: string; titulo: string; data: string; origem: string; perguntas: Pergunta[]; respostas: Respostas };
export async function ListaFormularios({ paciente, tipo }: { paciente: string; tipo: "anamnese" | "questionario" }) {
  const { p, pode, nutri } = await ficha(paciente);
  if (!pode("anamnese")) notFound();
  const { itens, modelos } = await dados(async (tx) => ({
    itens: (await tx.query<L>(`select id, titulo, data::text, origem, perguntas, respostas from app.formulario where paciente_id = $1 and arquivado_em is null and ${tipo === "anamnese" ? "tipo = 'anamnese'" : "tipo <> 'anamnese'"} order by data desc, criado_em desc`, [paciente])).rows,
    modelos: (await tx.query<{ id: string; nome: string; perfil: string | null }>("select id, nome, perfil from app.modelo where tipo = $1 and arquivado_em is null order by nome", [tipo])).rows,
  }));
  const an = tipo === "anamnese", rota = an ? "anamnese" : "questionarios", nome = an ? "Anamnese" : "Questionários", criar = an ? "Nova anamnese" : "Novo questionário";
  const nova = (classe: string) => nutri && (modelos.length > 0 || an) && <BotaoJanela botao={<>{Mais}{criar}</>} classe={classe} sobre={nome} titulo={criar} icone={an ? <NotebookPen size={20} /> : <ListChecks size={20} />}>
    <Formulario acao={novo} botao="Começar" className="campos"><input type="hidden" name="paciente" value={paciente} /><input type="hidden" name="que" value={tipo} />
      <label className="campo">Modelo<select name="modelo">{modelos.map((m) => <option key={m.id} value={m.id}>{m.nome}{m.perfil ? `, ${m.perfil.toLowerCase()}` : ""}</option>)}{an && <option value="">Em branco, texto livre</option>}</select><small>As perguntas são copiadas. Mudar o modelo depois não altera esta resposta.</small></label></Formulario></BotaoJanela>;
  const modelo = nutri && <Link className="botao discreto" href={`/biblioteca/tipo/${tipo}`}>Editar modelos</Link>;
  return (
    <><Cabeca sobre={nome} titulo={p.nome}>{itens.length > 0 && modelo}</Cabeca>
      {itens.length ? <Fila novo={nova("")}>{itens.map((i) => { const f = faltando(i.perguntas, i.respostas).length; return (
        <Cartao key={i.id} href={`/pacientes/${paciente}/${rota}/${i.id}`} sobre={dataBR(i.data)} titulo={i.titulo} acao={nutri && <AcaoItem fazer={{ que: "arquivar", tabela: "formulario", id: i.id }} botao="Excluir" confirmar="Mover para a lixeira" />}>
          {i.origem === "paciente" ? "Respondido pelo paciente" : "Preenchido na consulta"}{f > 0 && `. ${f} sem resposta`}{pedeAtencao(i.respostas) && <b className="bloco-forte">Pede atenção hoje</b>}</Cartao>); })}</Fila>
        : <section className="cartela"><Vazia icone={an ? <NotebookPen size={24} /> : <ListChecks size={24} />} titulo={an ? "Nenhuma anamnese ainda" : "Nenhum questionário ainda"} acoes={<>{nova("botao")}{modelo}</>}>{an ? "Comece por um modelo ou escreva livremente. O que faltar perguntar fica marcado." : "Aplique na consulta ou envie pela pré-consulta. A pontuação sai na hora."}</Vazia></section>}</>
  );
}
