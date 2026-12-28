import { AcaoItem } from "@/componentes/AcaoItem";
import { Cartao, Fila, Mais } from "@/componentes/Cabeca";
import { Formulario } from "@/componentes/Formulario";
import { BotaoJanela } from "@/componentes/Janela";
import { QUESTIONARIOS } from "@/nucleo/questionarios";
import { CRIAVEIS, TIPO_MODELO, type TipoModelo } from "@/nucleo/biblioteca";
import { novoModelo, trazerAnamneses, trazerQuestionarios } from "@/servidor/acoes-documento";
import { dados } from "@/servidor/contexto";
export const metadata = { title: "Biblioteca" };
export default async function P() {
  const { ms, nutri } = await dados(async (tx, q) => ({ nutri: q.funcao === "nutricionista", ms: (await tx.query<{ id: string; tipo: TipoModelo; nome: string; perfil: string | null }>("select id, tipo, nome, perfil from app.modelo where arquivado_em is null order by nome")).rows }));
  return (
    <>
      {nutri && <div className="acoes"><BotaoJanela botao={<>{Mais}Novo modelo</>} sobre="Biblioteca" titulo="Novo modelo"><Formulario acao={novoModelo} botao="Criar modelo" className="campos"><div className="par"><label className="campo">Tipo<select name="tipo">{CRIAVEIS.map((t) => <option key={t} value={t}>{TIPO_MODELO[t]}</option>)}</select></label><label className="campo">Nome<input name="nome" required minLength={2} maxLength={120} /></label></div></Formulario>
        <p className="suave pequeno">Modelo de plano alimentar nasce de um plano pronto, na ficha do paciente.</p></BotaoJanela></div>}
      {ms.length === 0 && <section className="bloco"><p className="vazio">Nenhum modelo ainda.</p></section>}
      {nutri && !ms.some((m) => m.tipo === "anamnese") && <section className="bloco"><h2>Anamneses prontas</h2><p className="suave">Quatro roteiros para começar: geral, retorno, infantil e esportiva. Você muda o que quiser.</p><Formulario acao={trazerAnamneses} botao="Adicionar à biblioteca" tipo="discreto" /></section>}
      {nutri && !QUESTIONARIOS.every((x) => ms.some((m) => m.tipo === "questionario" && m.nome === x.nome)) && <section className="bloco"><h2>Questionários de saúde</h2><p className="suave">PHQ-9, GAD-7 e IPAQ, com o texto oficial em português e a pontuação. Não mude as perguntas: elas perdem a validade. São triagem, não diagnóstico.</p><Formulario acao={trazerQuestionarios} botao="Adicionar questionários" tipo="discreto" /></section>}
      {(Object.keys(TIPO_MODELO) as TipoModelo[]).map((t) => { const l = ms.filter((m) => m.tipo === t); return l.length > 0 && <section className="bloco" key={t}><h2>{TIPO_MODELO[t]}</h2><Fila>{l.map((m) => <Cartao key={m.id} href={`/biblioteca/modelos/${m.id}`} titulo={m.nome} sobre={m.perfil ?? undefined} acao={nutri && <AcaoItem fazer={{ que: "arquivar", tabela: "modelo", id: m.id }} botao="Arquivar" confirmar="Confirmar" />} />)}</Fila></section>; })}
    </>
  );
}
