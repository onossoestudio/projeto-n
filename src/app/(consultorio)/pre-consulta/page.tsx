import { CalendarDays, ClipboardPen } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { diaCurto } from "@/comum";
import { Cabeca, Mais, Vazia } from "@/componentes/Cabeca";
import { Formulario } from "@/componentes/Formulario";
import { BotaoJanela } from "@/componentes/Janela";
import { EnviarPreConsulta, LinkAgendamento } from "@/componentes/PreConsulta";
import { cancelarLink } from "@/servidor/acoes-conexoes";
import { novoModelo } from "@/servidor/acoes-documento";
import { acesso, dados } from "@/servidor/contexto";
export const metadata = { title: "Pré-consulta" };
export default async function P() {
  if ((await acesso()).funcao !== "nutricionista") notFound();
  const d = await dados(async (tx) => ({
    pagina: (await tx.query<{ endereco: string; publicada: boolean; aceita_pedidos: boolean }>("select endereco, publicada, aceita_pedidos from app.pagina_publica")).rows[0],
    perguntas: (await tx.query<{ id: string; nome: string; n: number }>("select id, nome, jsonb_array_length(coalesce(conteudo -> 'perguntas', '[]')) n from app.modelo where tipo = 'pre_consulta' and arquivado_em is null order by lower(nome)")).rows,
    links: (await tx.query<{ id: string; paciente_id: string; nome: string; expira_em: Date; usado_em: Date | null }>("select l.id, l.paciente_id, p.nome, l.expira_em, l.usado_em from app.link_publico l join app.paciente p on p.id = l.paciente_id where l.tipo = 'pre_consulta' and l.cancelado_em is null and (l.usado_em > now() - interval '30 days' or l.usado_em is null and l.expira_em > now()) order by l.criado_em desc limit 30")).rows,
    pessoas: (await tx.query<{ id: string; nome: string }>("select id, nome from app.paciente where arquivado_em is null order by lower(nome)")).rows,
  }));
  const novo = <BotaoJanela botao={<>{Mais}Novo questionário</>} sobre="Pré-consulta" titulo="Novo questionário" icone={<ClipboardPen size={20} />}><Formulario acao={novoModelo} botao="Criar" className="campos"><input type="hidden" name="tipo" value="pre_consulta" /><label className="campo">Nome<input name="nome" required minLength={2} maxLength={120} autoFocus data-foco placeholder="Antes da primeira consulta" /><small>Na próxima tela você escreve as perguntas.</small></label></Formulario></BotaoJanela>;
  return <><Cabeca sobre="Pré-consulta" titulo="Antes da consulta" nota="O que a pessoa preenche ou escolhe sozinha, por link." />
    <div className="metades">
      <section className="cartela"><div className="linha titulo"><h2>Agendamento</h2><Link className="botao discreto" href="/ajustes/pagina">Configurar</Link></div>
        {d.pagina?.publicada ? <><p className="suave">{d.pagina.aceita_pedidos ? "Recebendo pedidos de horário. Nenhum entra na agenda sem alguém confirmar." : "Pausado. A página continua no ar, sem os horários."}</p><br /><LinkAgendamento link={`${process.env.APP_URL}/p/${d.pagina.endereco}`} aceita={d.pagina.aceita_pedidos} /></>
          : <Vazia icone={<CalendarDays size={24} />} titulo="Página fora do ar" acoes={<Link className="botao" href="/ajustes/pagina">Preparar página</Link>}>Com ela no ar, a pessoa escolhe um horário livre e deixa nome e telefone.</Vazia>}</section>
      <div className="pilha"><section className="cartela"><div className="linha titulo"><h2>Questionários</h2>{d.perguntas.length > 0 && novo}</div>
          {d.perguntas.length ? <ul className="lista">{d.perguntas.map((m) => <li key={m.id} className="linha"><div><Link className="nome" href={`/biblioteca/modelos/${m.id}`}>{m.nome}</Link><p className="suave pequeno">{m.n} {m.n === 1 ? "pergunta" : "perguntas"}</p></div>
            <BotaoJanela botao="Enviar" classe="botao discreto" sobre={m.nome} titulo="Para quem?"><EnviarPreConsulta pessoas={d.pessoas} perguntas={m.id} /></BotaoJanela></li>)}</ul>
            : <Vazia icone={<ClipboardPen size={24} />} titulo="Nenhum questionário ainda" acoes={novo}>A resposta cai direto na ficha. Cada link serve para uma pessoa e vence sozinho.</Vazia>}</section>
        {d.links.length > 0 && <section className="cartela"><h2>Links enviados</h2><ul className="lista">{d.links.map((l) => <li key={l.id} className="linha"><div><Link className="nome" href={`/pacientes/${l.paciente_id}${l.usado_em ? "/questionarios" : ""}`}>{l.nome}</Link><p className="suave pequeno">{l.usado_em ? `Respondido em ${diaCurto(l.usado_em)}` : `Esperando resposta até ${diaCurto(l.expira_em)}`}</p></div>{!l.usado_em && <Formulario acao={cancelarLink} botao="Cancelar" tipo="discreto" confirmar="Cancelar link"><input type="hidden" name="id" value={l.id} /></Formulario>}</li>)}</ul></section>}</div>
    </div></>;
}
