import { AcaoItem } from "@/componentes/AcaoItem";
import { Cartao, Fila, Mais } from "@/componentes/Cabeca";
import { FaltaFinalizar } from "@/componentes/FaltaFinalizar";
import { Formulario } from "@/componentes/Formulario";
import { BotaoJanela } from "@/componentes/Janela";
import { LICENCIADOS } from "@/nucleo/licenciados";
import { QUESTIONARIOS } from "@/nucleo/questionarios";
import { CRIAVEIS, TIPO_MODELO, type TipoModelo } from "@/nucleo/biblioteca";
import { novoModelo, receberLicenciado, trazerAnamneses, trazerQuestionarios } from "@/servidor/acoes-documento";
import { dados } from "@/servidor/contexto";
export const metadata = { title: "Biblioteca" };
export default async function P() {
  const { ms, nutri } = await dados(async (tx, q) => ({ nutri: q.funcao === "nutricionista", ms: (await tx.query<{ id: string; tipo: TipoModelo; nome: string; perfil: string | null }>("select id, tipo, nome, perfil from app.modelo where arquivado_em is null order by nome")).rows }));
  const faltam = LICENCIADOS.filter((l) => !ms.some((m) => m.tipo === "questionario" && m.nome === l.nome));
  return (
    <>
      {nutri && <div className="acoes"><BotaoJanela botao={<>{Mais}Novo modelo</>} sobre="Biblioteca" titulo="Novo modelo"><Formulario acao={novoModelo} botao="Criar modelo" className="campos"><div className="par"><label className="campo">Tipo<select name="tipo">{CRIAVEIS.map((t) => <option key={t} value={t}>{TIPO_MODELO[t]}</option>)}</select></label><label className="campo">Nome<input name="nome" required minLength={2} maxLength={120} /></label></div></Formulario>
        <p className="suave pequeno">Modelo de plano alimentar nasce de um plano pronto, na ficha do paciente.</p></BotaoJanela></div>}
      {ms.length === 0 && <section className="bloco"><p className="vazio">Nenhum modelo ainda.</p></section>}
      {nutri && !ms.some((m) => m.tipo === "anamnese") && <section className="bloco"><h2>Anamneses prontas</h2><p className="suave">Quatro roteiros para começar: geral, retorno, infantil e esportiva. Você muda o que quiser.</p><Formulario acao={trazerAnamneses} botao="Adicionar à biblioteca" tipo="discreto" /></section>}
      {nutri && !QUESTIONARIOS.every((x) => ms.some((m) => m.tipo === "questionario" && m.nome === x.nome)) && <section className="bloco"><h2>Questionários de saúde</h2><p className="suave">PHQ-9, GAD-7 e IPAQ, com o texto oficial em português e a pontuação. Não mude as perguntas: elas perdem a validade. São triagem, não diagnóstico.</p><Formulario acao={trazerQuestionarios} botao="Adicionar questionários" tipo="discreto" /></section>}
      {(Object.keys(TIPO_MODELO) as TipoModelo[]).map((t) => { const l = ms.filter((m) => m.tipo === t); return l.length > 0 && <section className="bloco" key={t}><h2>{TIPO_MODELO[t]}</h2><Fila>{l.map((m) => <Cartao key={m.id} href={`/biblioteca/modelos/${m.id}`} titulo={m.nome} sobre={m.perfil ?? undefined} acao={nutri && <AcaoItem fazer={{ que: "arquivar", tabela: "modelo", id: m.id }} botao="Arquivar" confirmar="Confirmar" />} />)}</Fila></section>; })}
      {nutri && faltam.length > 0 && <section className="bloco" id="com-licenca"><h2>Questionários com licença</h2><FaltaFinalizar>Estes textos têm dono e só entram com autorização. Quando ela chegar, cole o texto oficial aqui: a pontuação já está pronta.</FaltaFinalizar>
        <ul className="lista">{faltam.map((l) => <li key={l.chave} className="linha"><div><span className="nome">{l.nome}</span><p className="suave">{l.perfil}</p></div><BotaoJanela botao="Ver como liberar" classe="botao discreto" sobre="Questionário com licença" titulo={l.nome}>
          <p>Direitos de {l.dono}. {l.pedir}</p><p><a href={l.onde} target="_blank" rel="noreferrer">Abrir a página do pedido</a></p>
          <Formulario acao={receberLicenciado} botao="Guardar na biblioteca" className="campos"><input type="hidden" name="chave" value={l.chave} />
            <label className="campo">Texto oficial em português<textarea name="texto" rows={10} required maxLength={30000} /><small>Uma pergunta por linha, {l.itens} no total. Embaixo dela, as opções, uma por linha e começando com hífen{l.chave !== "bristol" && ", com os pontos no fim entre parênteses"}. Se as opções forem as mesmas em todas, escreva só uma vez, antes da primeira pergunta. {l.dica}</small></label>
            <label className="campo">Autorização<input name="licenca" required maxLength={300} placeholder="Número, data ou e-mail da resposta" /></label>
            <label className="marcar"><input type="checkbox" name="confirmo" required /><span>Tenho autorização do titular para usar este questionário neste sistema</span></label></Formulario></BotaoJanela></li>)}</ul></section>}
    </>
  );
}
