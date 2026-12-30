import { Utensils } from "lucide-react";
import { notFound } from "next/navigation";
import { diaCurto } from "@/comum";
import { AcaoItem } from "@/componentes/AcaoItem";
import { Cabeca, Cartao, Fila, Mais, Vazia } from "@/componentes/Cabeca";
import { BotaoJanela } from "@/componentes/Janela";
import { Formulario } from "@/componentes/Formulario";
import { novoPlano } from "@/servidor/acoes-plano";
import { entregarTrocas } from "@/servidor/acoes-app";
import { marcarRetirada } from "@/servidor/acoes-ficha";
import { dados } from "@/servidor/contexto";
import { ficha } from "@/servidor/ficha";
import { nomeDias } from "@/servidor/folha-plano";
export const metadata = { title: "Plano alimentar" };
const ESTADO: Record<string, string> = { rascunho: "Rascunho", em_revisao: "Em revisão", aprovado: "Aprovado, falta liberar", liberado: "Liberado" };
type L = { id: string; nome: string; dias: number[]; estado: string; criado_em: Date };
type E = { id: string; titulo: string; resumo: string | null; criado_em: Date; retirado_em: Date | null; tipo: string };
export default async function P({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, { p: pessoa, pode, nutri, clinica } = await ficha(id);
  if (!pode("planos")) notFound();
  const d = await dados(async (tx) => ({
    planos: (await tx.query<L>("select id, nome, dias, estado, criado_em from app.plano where paciente_id = $1 and arquivado_em is null order by criado_em desc", [id])).rows,
    modelos: (await tx.query<{ id: string; nome: string; perfil: string | null; instrucoes: string | null }>("select id, nome, perfil, instrucoes from app.modelo where tipo = 'plano' and arquivado_em is null order by nome")).rows,
    grupos: nutri ? (await tx.query<{ id: string; nome: string; n: number }>("select id, nome, jsonb_array_length(itens)::int n from app.grupo_equivalente where arquivado_em is null order by nome")).rows : [],
    entregas: (await tx.query<E>("select id, titulo, resumo, criado_em, retirado_em, tipo from app.entrega where paciente_id = $1 order by criado_em desc limit 40", [id])).rows,
  }));
  const trocas = nutri && d.grupos.length > 0 && <BotaoJanela botao="Lista de substituição" classe="botao discreto" sobre="Prescrição alimentar" titulo="Lista de substituição"><p className="suave">O paciente recebe os grupos marcados e troca um alimento por outro do mesmo grupo. O que conflita com as alergias da ficha fica de fora sozinho. Entregar de novo troca a lista anterior.</p>
    <Formulario acao={entregarTrocas} botao="Entregar ao paciente" className="campos"><input type="hidden" name="paciente" value={id} />{d.grupos.map((g) => <label key={g.id} className="marcar"><input type="checkbox" name="grupo" value={g.id} defaultChecked /><span>{g.nome}<small>{g.n === 1 ? "1 alimento" : `${g.n} alimentos`}</small></span></label>)}</Formulario></BotaoJanela>;
  const novo = (classe: string) => clinica && <BotaoJanela botao={<>{Mais}Novo plano</>} classe={classe} sobre="Prescrição alimentar" titulo="Novo plano" icone={<Utensils size={20} />}><Formulario acao={novoPlano} botao="Criar plano" className="campos"><input type="hidden" name="paciente" value={id} /><label className="campo">Começar de<select name="modelo"><option value="">Refeições em branco</option>{d.modelos.map((m) => <option key={m.id} value={m.id}>{m.nome}{m.perfil && `, ${m.perfil.toLowerCase()}`}</option>)}</select></label></Formulario>
        {d.modelos.some((m) => m.instrucoes) && <details><summary>Instruções dos modelos</summary>{d.modelos.filter((m) => m.instrucoes).map((m) => <div key={m.id}><h3>{m.nome}</h3><p className="quebra">{m.instrucoes}</p></div>)}</details>}</BotaoJanela>;
  return (
    <>
      <Cabeca sobre="Prescrição alimentar" titulo={pessoa.nome}>{trocas}{nutri && d.planos.some((p) => p.estado === "liberado") && <BotaoJanela botao="Lista de compras" classe="botao discreto" sobre="Prescrição alimentar" titulo="Lista de compras"><p className="suave">Soma os planos liberados da semana. Se houver família ligada, junta todos da casa.</p><p className="acoes"><a className="botao" href={`/api/folha/compras/${id}`} target="_blank" rel="noreferrer">Abrir PDF</a><a className="botao discreto" href={`/api/folha/compras/${id}?formato=word`}>Baixar Word</a></p></BotaoJanela>}</Cabeca>
        {d.planos.length ? <Fila novo={novo("")}>{d.planos.map((p) => <Cartao key={p.id} href={`/pacientes/${id}/planos/${p.id}`} sobre={ESTADO[p.estado]} titulo={p.nome} acao={clinica &&
          <span className="acoes"><Formulario acao={novoPlano} botao="Duplicar" tipo="discreto"><input type="hidden" name="paciente" value={id} /><input type="hidden" name="copiar" value={p.id} /></Formulario><AcaoItem fazer={{ que: "arquivar", tabela: "plano", id: p.id }} botao="Excluir" confirmar="Mover para a lixeira" /></span>}>{nomeDias(p.dias)}. Criado em {diaCurto(p.criado_em)}</Cartao>)}</Fila> : <section className="cartela"><Vazia icone={<Utensils size={24} />} titulo="Nenhum plano ainda" acoes={novo("botao")}>Comece em branco ou por um modelo seu. A meta vem do cálculo energético.</Vazia></section>}

      {d.entregas.length > 0 && <section className="cartela"><h2>Entregue ao paciente</h2><p className="suave">Cada entrega fica guardada como saiu, mesmo que o plano mude depois.</p>
        <ul className="lista">{d.entregas.map((e) => <li key={e.id} className="linha"><div><span className={e.retirado_em ? "nome riscado" : "nome"}>{e.titulo}</span><p className="suave">{diaCurto(e.criado_em)}{e.resumo && `. ${e.resumo}`}{e.retirado_em && ` Retirado em ${diaCurto(e.retirado_em)}.`}</p></div>
          <span className="acoes">{nutri && e.tipo === "plano" && <a className="botao discreto" href={`/api/folha/entrega/${e.id}`} target="_blank" rel="noreferrer">PDF</a>}{nutri && !e.retirado_em && <Formulario acao={marcarRetirada} botao="Retirar" tipo="discreto" confirmar="Retirar entrega"><input type="hidden" name="id" value={e.id} /></Formulario>}</span></li>)}</ul></section>}
    </>
  );
}
