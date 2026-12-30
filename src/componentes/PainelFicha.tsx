import Link from "next/link";
import { diaCurto, primeiroNome } from "@/comum";
import { boasVindas } from "@/nucleo/voz";
import { cancelarLink } from "@/servidor/acoes-conexoes";
import { apagarNota, criarNota, encaminhar, responderDuvida } from "@/servidor/acoes-ficha";
import { dados } from "@/servidor/contexto";
import { vozDe } from "@/servidor/cuidados";
import type { PacienteFicha } from "@/servidor/ficha";
import { EnviarLink } from "./EnviarLink";
import { Formulario } from "./Formulario";
import { BotaoJanela } from "./Janela";
import { MensagemPronta } from "./MensagemPronta";
const LINK: Record<string, string> = { pre_consulta: "Pré-consulta", documento: "Documento para aceite", chamada: "Videochamada", pagamento: "Pagamento", pesquisa: "Pesquisa de satisfação" };
/** Links enviados, pré-consulta e boas-vindas. Só cadastro: serve à nutricionista e à secretária. */
export async function LinksPaciente({ p, nutri, pre }: { p: PacienteFicha; nutri: boolean; pre: boolean }) {
  const d = await dados(async (tx) => ({ voz: await vozDe(tx),
    mensagens: (await tx.query<{ id: string; nome: string; texto: string }>("select id, nome, conteudo ->> 'texto' texto from app.modelo where tipo = 'mensagem' and arquivado_em is null order by nome")).rows,
    perguntas: (await tx.query<{ id: string; nome: string }>("select id, nome from app.modelos_pre_consulta()")).rows,
    links: (await tx.query<{ id: string; tipo: string; expira_em: Date; usado_em: Date | null }>("select id, tipo, expira_em, usado_em from app.link_publico where paciente_id = $1 and cancelado_em is null and (usado_em is not null or expira_em > now()) order by criado_em desc limit 10", [p.id])).rows }));
  return <section className="cartela"><h2>Pré-consulta e links</h2>
    {d.links.length > 0 && <ul className="lista">{d.links.map((l) => <li key={l.id} className="linha"><div><span className="nome">{LINK[l.tipo]}</span><p className="suave pequeno">{l.usado_em ? `Respondido em ${diaCurto(l.usado_em)}` : `Vale até ${diaCurto(l.expira_em)}`}</p></div>{!l.usado_em && (pre || l.tipo !== "pre_consulta") && <Formulario acao={cancelarLink} botao="Cancelar link" tipo="discreto"><input type="hidden" name="id" value={l.id} /></Formulario>}</li>)}</ul>}
    <div className="acoes">{!pre ? null : d.perguntas.length ? <BotaoJanela botao="Enviar pré-consulta" classe="botao discreto" sobre="Pré-consulta" titulo="Criar link para a pessoa responder"><EnviarLink paciente={p.id} tipo="pre_consulta" botao="Criar link" opcoes={d.perguntas} /></BotaoJanela> : <p className="suave pequeno">Para enviar uma pré-consulta, a nutricionista precisa criar as perguntas em Pré-consulta.</p>}
      <BotaoJanela botao="Mensagem de boas-vindas" classe="botao discreto" sobre="Contato" titulo="Mensagem de boas-vindas"><MensagemPronta texto={boasVindas(primeiroNome(p), d.voz)} telefone={p.aceita_whatsapp ? p.telefone : null} evitar={d.voz.evitar} />{nutri && <p className="suave pequeno">Mude o jeito em <Link href="/ajustes/voz">Jeito de falar</Link>.</p>}</BotaoJanela>
      {d.mensagens.length > 0 && <BotaoJanela botao="Mensagens prontas" classe="botao discreto" sobre="Contato" titulo="Mensagens prontas">{d.mensagens.map((m) => <details key={m.id} name="mensagem"><summary>{m.nome}</summary><MensagemPronta texto={(m.texto ?? "").replaceAll("{nome}", primeiroNome(p))} telefone={p.aceita_whatsapp ? p.telefone : null} evitar={d.voz.evitar} /></details>)}</BotaoJanela>}</div></section>;
}
/** As notas são da nutricionista. Quem ela autoriza só lê. */
export async function Notas({ paciente, nutri }: { paciente: string; nutri: boolean }) {
  const { l, outros } = await dados(async (tx) => ({ l: (await tx.query<{ id: string; texto: string; criado_em: Date }>("select id, texto, criado_em from app.nota where paciente_id = $1 and arquivado_em is null order by criado_em desc limit 50", [paciente])).rows,
    outros: nutri && (await tx.query("select 1 from app.membro where revogado_em is null and 'notas' = any(liberacoes) limit 1")).rows.length > 0 }));
  const quem = outros ? "Você e a estagiária leem, porque a chave está ligada em Equipe." : "Só você lê.";
  if (!nutri) return <section className="cartela"><h2>Notas da nutricionista</h2>{l.length ? <ul className="lista">{l.map((n) => <li key={n.id}><p className="quebra">{n.texto}</p><span className="suave pequeno">{diaCurto(n.criado_em)}</span></li>)}</ul> : <p className="vazio">Nenhuma nota nesta ficha.</p>}</section>;
  return <section className="cartela"><div className="linha titulo"><h2>Notas</h2><BotaoJanela botao="Nova nota" classe="botao discreto" sobre="Notas" titulo="Nova nota"><Formulario acao={criarNota} botao="Guardar nota" className="campos"><input type="hidden" name="paciente" value={paciente} /><label className="campo">Nota<textarea name="texto" required maxLength={4000} rows={5} autoFocus data-foco /><small>{quem}</small></label></Formulario></BotaoJanela></div>
    {l.length ? <ul className="lista">{l.map((n) => <li key={n.id}><p className="quebra">{n.texto}</p><div className="linha"><span className="suave pequeno">{diaCurto(n.criado_em)}</span><Formulario acao={apagarNota} botao="Excluir" tipo="discreto" confirmar="Mover para a lixeira"><input type="hidden" name="id" value={n.id} /></Formulario></div></li>)}</ul> : <p className="vazio">Nenhuma nota ainda. {quem}</p>}</section>;
}
export async function Duvidas({ paciente, nutri }: { paciente: string; nutri: boolean }) {
  const l = await dados(async (tx) => (await tx.query<{ id: string; duvida: string; resposta: string | null; criado_em: Date }>("select id, duvida, resposta, criado_em from app.encaminhamento where paciente_id = $1 order by resposta is not null, criado_em desc limit 10", [paciente])).rows);
  if (nutri && !l.some((x) => !x.resposta)) return null;
  return <section className="cartela"><div className="linha titulo"><h2>{nutri ? "Dúvidas da estagiária" : "Dúvidas para a nutricionista"}</h2>{!nutri && <BotaoJanela botao="Encaminhar dúvida" classe="botao discreto" sobre="Equipe" titulo="Encaminhar dúvida"><Formulario acao={encaminhar} botao="Encaminhar" className="campos"><input type="hidden" name="paciente" value={paciente} /><label className="campo">Dúvida<textarea name="duvida" required maxLength={4000} rows={5} autoFocus data-foco /><small>A nutricionista recebe com a ficha junto.</small></label></Formulario></BotaoJanela>}</div>
    {l.length ? <ul className="lista">{l.map((x) => <li key={x.id}><p className="quebra">{x.duvida}</p><p className="suave pequeno">{diaCurto(x.criado_em)}</p>{x.resposta ? <p className="resposta quebra">{x.resposta}</p> : nutri ? <BotaoJanela botao="Responder" sobre="Dúvida da estagiária" titulo="Responder"><p className="quebra">{x.duvida}</p><Formulario acao={responderDuvida} botao="Enviar resposta" className="campos"><input type="hidden" name="id" value={x.id} /><label className="campo">Resposta<textarea name="resposta" required maxLength={4000} rows={5} autoFocus data-foco /></label></Formulario></BotaoJanela> : <p className="suave pequeno">Aguardando resposta</p>}</li>)}</ul> : <p className="vazio">Nenhuma dúvida enviada.</p>}</section>;
}
